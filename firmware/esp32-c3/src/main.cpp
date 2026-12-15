#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "config.h"
#include "sensors.h"
#include "offline_buffer.h"

WiFiClient wifiClient;
PubSubClient mqttClient(wifiClient);
SensorManager sensors;
OfflineRingBuffer offlineBuffer;

uint32_t sequenceCounter = 0;
unsigned long lastTelemetryTime = 0;
unsigned long lastHeartbeatTime = 0;

// Topics
char telemetryTopic[96];
char statusTopic[96];
char batteryTopic[96];

void setupMqttTopics() {
    snprintf(telemetryTopic, sizeof(telemetryTopic), "farm/%s/sheep/%s/telemetry", DEFAULT_FARM_ID, SHEEP_TAG);
    snprintf(statusTopic, sizeof(statusTopic), "farm/%s/devices/%s/status", DEFAULT_FARM_ID, DEVICE_SERIAL);
    snprintf(batteryTopic, sizeof(batteryTopic), "farm/%s/devices/%s/battery", DEFAULT_FARM_ID, DEVICE_SERIAL);
}

void connectWifi() {
    if (WiFi.status() == WL_CONNECTED) return;

    Serial.printf("[WiFi] Connecting to %s...\n", WIFI_SSID);
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    int attempts = 0;
    while (WiFi.status() != WL_CONNECTED && attempts < 20) {
        delay(500);
        Serial.print(".");
        attempts++;
    }

    if (WiFi.status() == WL_CONNECTED) {
        Serial.printf("\n[WiFi] Connected. IP: %s | RSSI: %d dBm\n",
                      WiFi.localIP().toString().c_str(), WiFi.RSSI());
    } else {
        Serial.println("\n[WiFi] Connection timeout. Buffering sensor readings locally...");
    }
}

void connectMqtt() {
    if (mqttClient.connected() || WiFi.status() != WL_CONNECTED) return;

    Serial.printf("[MQTT] Connecting to broker %s:%d...\n", MQTT_BROKER_HOST, MQTT_BROKER_PORT);

    // Prepare Last Will and Testament (LWT) payload
    StaticJsonDocument<128> lwtDoc;
    lwtDoc["status"] = "LWT_DISCONNECT";
    lwtDoc["deviceSerial"] = DEVICE_SERIAL;
    char lwtPayload[128];
    serializeJson(lwtDoc, lwtPayload);

    // Connect with LWT: willTopic, willQoS=1, willRetain=true
    if (mqttClient.connect(DEVICE_SERIAL, MQTT_USER, MQTT_PASS, statusTopic, 1, true, lwtPayload)) {
        Serial.println("[MQTT] Connected successfully to Mosquitto broker.");

        // Publish ONLINE status
        StaticJsonDocument<192> statusDoc;
        statusDoc["status"] = "ONLINE";
        statusDoc["firmwareVersion"] = FIRMWARE_VERSION;
        statusDoc["ipAddress"] = WiFi.localIP().toString();
        statusDoc["wifiRssi"] = WiFi.RSSI();
        char statusPayload[192];
        serializeJson(statusDoc, statusPayload);
        mqttClient.publish(statusTopic, statusPayload, true);

        // Flush buffered readings accumulated during network disconnects
        flushOfflineBuffer();
    } else {
        Serial.printf("[MQTT] Failed, state: %d. Telemetry will be buffered.\n", mqttClient.state());
    }
}

void flushOfflineBuffer() {
    if (offlineBuffer.isEmpty()) return;

    Serial.printf("[Buffer] Reconnected. Flushing %d buffered telemetry packets...\n", offlineBuffer.size());
    TelemetryPacket packet;

    while (offlineBuffer.pop(packet)) {
        StaticJsonDocument<384> doc;
        doc["sequenceNumber"] = packet.sequenceNumber;
        doc["timestamp"] = packet.timestampEpoch;
        doc["accelX"] = packet.accelX;
        doc["accelY"] = packet.accelY;
        doc["accelZ"] = packet.accelZ;
        doc["gyroX"] = packet.gyroX;
        doc["gyroY"] = packet.gyroY;
        doc["gyroZ"] = packet.gyroZ;
        doc["temperatureCelsius"] = packet.temperatureCelsius;
        doc["temperatureSensorValid"] = packet.tempValid;
        doc["batteryPercentage"] = packet.batteryPct;
        doc["batteryVoltage"] = packet.batteryVolt;
        doc["wifiRssi"] = packet.wifiRssi;
        doc["isBuffered"] = true;

        char buffer[384];
        serializeJson(doc, buffer);
        mqttClient.publish(telemetryTopic, buffer, false);
        delay(30); // Yield to prevent buffer flooding
    }
    Serial.println("[Buffer] Offline buffer flush complete.");
}

void publishTelemetry() {
    sequenceCounter++;

    float ax, ay, az, gx, gy, gz;
    sensors.readImu(ax, ay, az, gx, gy, gz);

    bool tempValid = true;
    float temp = sensors.readTemperature(tempValid);

    uint8_t battPct;
    float battVolt;
    sensors.readBattery(battPct, battVolt);

    int8_t rssi = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : -99;

    TelemetryPacket packet;
    packet.sequenceNumber = sequenceCounter;
    packet.timestampEpoch = millis(); // Local epoch timestamp
    packet.accelX = ax;
    packet.accelY = ay;
    packet.accelZ = az;
    packet.gyroX = gx;
    packet.gyroY = gy;
    packet.gyroZ = gz;
    packet.temperatureCelsius = temp;
    packet.tempValid = tempValid;
    packet.batteryPct = battPct;
    packet.batteryVolt = battVolt;
    packet.wifiRssi = rssi;
    packet.isBuffered = false;

    if (mqttClient.connected()) {
        StaticJsonDocument<384> doc;
        doc["sequenceNumber"] = packet.sequenceNumber;
        doc["timestamp"] = (uint32_t)(millis() / 1000);
        doc["accelX"] = packet.accelX;
        doc["accelY"] = packet.accelY;
        doc["accelZ"] = packet.accelZ;
        doc["gyroX"] = packet.gyroX;
        doc["gyroY"] = packet.gyroY;
        doc["gyroZ"] = packet.gyroZ;
        doc["temperatureCelsius"] = packet.temperatureCelsius;
        doc["temperatureSensorValid"] = packet.tempValid;
        doc["batteryPercentage"] = packet.batteryPct;
        doc["batteryVoltage"] = packet.batteryVolt;
        doc["wifiRssi"] = packet.wifiRssi;
        doc["isBuffered"] = false;

        char buffer[384];
        serializeJson(doc, buffer);
        mqttClient.publish(telemetryTopic, buffer, false);
        Serial.printf("[Telemetry #%u] Temp: %.2f C | Batt: %u%% | Accel: (%.2f, %.2f, %.2f)\n",
                      sequenceCounter, temp, battPct, ax, ay, az);
    } else {
        // Disconnected: save to local ring buffer
        offlineBuffer.push(packet);
        Serial.printf("[Telemetry #%u BUFFERED] Network offline. Buffer items: %d/%d\n",
                      sequenceCounter, offlineBuffer.size(), OFFLINE_BUFFER_CAPACITY);
    }
}

void setup() {
    Serial.begin(115200);
    delay(1000);
    Serial.println("\n=================================================");
    Serial.println("  SMART SHEEP WEARABLE COLLAR - ESP32-C3");
    Serial.printf("  Serial: %s | Firmware: %s\n", DEVICE_SERIAL, FIRMWARE_VERSION);
    Serial.println("=================================================");

    setupMqttTopics();
    sensors.init();

    mqttClient.setServer(MQTT_BROKER_HOST, MQTT_BROKER_PORT);
    mqttClient.setBufferSize(512);

    connectWifi();
    connectMqtt();
}

void loop() {
    if (WiFi.status() != WL_CONNECTED) {
        connectWifi();
    } else if (!mqttClient.connected()) {
        connectMqtt();
    }

    mqttClient.loop();

    unsigned long now = millis();

    // Regular Telemetry Ingestion Window
    if (now - lastTelemetryTime >= TELEMETRY_INTERVAL_MS) {
        lastTelemetryTime = now;
        publishTelemetry();
    }

    // Regular Battery Heartbeat
    if (now - lastHeartbeatTime >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeatTime = now;
        if (mqttClient.connected()) {
            uint8_t battPct;
            float battVolt;
            sensors.readBattery(battPct, battVolt);

            StaticJsonDocument<128> battDoc;
            battDoc["batteryPercentage"] = battPct;
            battDoc["batteryVoltage"] = battVolt;
            char buffer[128];
            serializeJson(battDoc, buffer);
            mqttClient.publish(batteryTopic, buffer, true);
        }
    }
}

