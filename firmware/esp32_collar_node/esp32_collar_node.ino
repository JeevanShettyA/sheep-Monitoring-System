/*
 * ==============================================================================
 * KURISTRA SMART SHEEP MONITORING - RAW TELEMETRY COLLAR NODE
 * Sensors: ICM-20948 + TMP117 on shared I2C bus (SDA = GPIO 4, SCL = GPIO 5)
 * Zero edge detection: streams raw IMU + Temp over Wi-Fi to laptop backend.
 * ==============================================================================
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <time.h>
#include <sys/time.h>

// ================= USER CONFIGURATION =================
const char* WIFI_SSID        = "Abhi";
const char* WIFI_PASSWORD    = "12345678";
const char* KURISTRA_API_URL = "http://172.20.10.3:3001/api/telemetry/push";

// Change these 3 lines per collar for multi-sheep
const char* DEVICE_SERIAL = "ESP32-COLLAR-01";
const char* SHEEP_TAG     = "KUR-001";
const char* SHEEP_NAME    = "Kuristra Sheep 01";

#define I2C_SDA_PIN 6
#define I2C_SCL_PIN 7
const unsigned long TELEMETRY_INTERVAL_MS = 500; // 2Hz raw stream
// ======================================================

uint8_t icmAddr = 0;
uint8_t tmpAddr = 0;
bool icmFound = false;
bool tmpFound = false;

unsigned long lastTransmitTime = 0;
unsigned long sequenceNumber = 0;

float ax = 0.0, ay = 0.0, az = 1.0;
float gx = 0.0, gy = 0.0, gz = 0.0;
float tempC = 0.0;
int batteryPct = 100;
float batteryVolt = 4.18;

// 64-packet SRAM Offline Ring Buffer
#define BUFFER_CAPACITY 64
struct RawTelemetryPacket {
  unsigned long seq;
  char timestampIso[32];
  float ax, ay, az, gx, gy, gz, temp, batteryVolt;
  int batteryPct, rssi;
  bool isBuffered;
};
RawTelemetryPacket packetRingBuffer[BUFFER_CAPACITY];
int bufferHead = 0, bufferTail = 0, bufferCount = 0;

void queuePacket(const RawTelemetryPacket& p) {
  if (bufferCount >= BUFFER_CAPACITY) {
    bufferTail = (bufferTail + 1) % BUFFER_CAPACITY;
    bufferCount--;
  }
  packetRingBuffer[bufferHead] = p;
  bufferHead = (bufferHead + 1) % BUFFER_CAPACITY;
  bufferCount++;
}

bool dequeuePacket(RawTelemetryPacket& p) {
  if (bufferCount == 0) return false;
  p = packetRingBuffer[bufferTail];
  bufferTail = (bufferTail + 1) % BUFFER_CAPACITY;
  bufferCount--;
  return true;
}

String getIsoUtcTimestamp() {
  struct timeval tv;
  gettimeofday(&tv, NULL);
  struct tm* timeinfo = gmtime(&tv.tv_sec);
  if (tv.tv_sec < 1700000000) {
    unsigned long nowMs = millis();
    char buf[36];
    snprintf(buf, sizeof(buf), "2026-12-15T00:%02lu:%02lu.%03luZ",
      (nowMs / 60000) % 60, (nowMs / 1000) % 60, nowMs % 1000);
    return String(buf);
  }
  char strftime_buf[32], buf[36];
  strftime(strftime_buf, sizeof(strftime_buf), "%Y-%m-%dT%H:%M:%S", timeinfo);
  snprintf(buf, sizeof(buf), "%s.%03ldZ", strftime_buf, tv.tv_usec / 1000);
  return String(buf);
}

void writeReg(uint8_t addr, uint8_t reg, uint8_t val) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.write(val);
  Wire.endTransmission(true);
}

uint8_t readReg(uint8_t addr, uint8_t reg) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.endTransmission(false);
  Wire.requestFrom((int)addr, 1, true);
  return Wire.available() ? Wire.read() : 0xFF;
}

void initSensors() {
  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  Wire.setClock(100000);

  // 1. Scan ICM-20948 (0x69 or 0x68, WHO_AM_I reg 0x00 == 0xEA)
  uint8_t icmCandidates[2] = { 0x69, 0x68 };
  for (int i = 0; i < 2; i++) {
    uint8_t addr = icmCandidates[i];
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      writeReg(addr, 0x7F, 0x00); // Bank 0
      uint8_t who = readReg(addr, 0x00);
      if (who == 0xEA) {
        icmAddr = addr;
        icmFound = true;
        writeReg(icmAddr, 0x7F, 0x00); // Bank 0
        writeReg(icmAddr, 0x06, 0x01); // PWR_MGMT_1: Wake + auto clock
        writeReg(icmAddr, 0x07, 0x00); // PWR_MGMT_2: Enable Accel + Gyro
        Serial.printf("[I2C] ICM-20948 ready at 0x%02X (SDA=%d, SCL=%d)\n",
          icmAddr, I2C_SDA_PIN, I2C_SCL_PIN);
        break;
      }
    }
  }
  if (!icmFound) {
    Serial.printf("[I2C ERR] ICM-20948 not found on SDA=%d, SCL=%d\n", I2C_SDA_PIN, I2C_SCL_PIN);
  }

  // 2. Scan TMP117 (0x48..0x4B) on the same SDA=4, SCL=5 bus
  uint8_t tmpCandidates[4] = { 0x48, 0x49, 0x4A, 0x4B };
  for (int i = 0; i < 4; i++) {
    Wire.beginTransmission(tmpCandidates[i]);
    if (Wire.endTransmission() == 0) {
      tmpAddr = tmpCandidates[i];
      tmpFound = true;
      Serial.printf("[I2C] TMP117 ready at 0x%02X (SDA=%d, SCL=%d)\n",
        tmpAddr, I2C_SDA_PIN, I2C_SCL_PIN);
      break;
    }
  }
  if (!tmpFound) {
    Serial.printf("[I2C ERR] TMP117 not found on SDA=%d, SCL=%d\n", I2C_SDA_PIN, I2C_SCL_PIN);
  }
}

void readRawSensors() {
  // Read ICM-20948 Accel + Gyro (Bank 0: 0x2D..0x38 = 12 bytes)
  if (icmFound) {
    Wire.beginTransmission(icmAddr);
    Wire.write(0x2D);
    Wire.endTransmission(false);
    Wire.requestFrom((int)icmAddr, 12, true);
    if (Wire.available() >= 12) {
      int16_t rawAx = (Wire.read() << 8) | Wire.read();
      int16_t rawAy = (Wire.read() << 8) | Wire.read();
      int16_t rawAz = (Wire.read() << 8) | Wire.read();
      int16_t rawGx = (Wire.read() << 8) | Wire.read();
      int16_t rawGy = (Wire.read() << 8) | Wire.read();
      int16_t rawGz = (Wire.read() << 8) | Wire.read();

      ax = (float)rawAx / 16384.0f;
      ay = (float)rawAy / 16384.0f;
      az = (float)rawAz / 16384.0f;

      gx = ((float)rawGx / 131.0f) * (3.1415926f / 180.0f);
      gy = ((float)rawGy / 131.0f) * (3.1415926f / 180.0f);
      gz = ((float)rawGz / 131.0f) * (3.1415926f / 180.0f);
    }
  }

  // Read TMP117 Temperature (reg 0x00, 0.0078125 °C/LSB)
  if (tmpFound) {
    Wire.beginTransmission(tmpAddr);
    Wire.write(0x00);
    Wire.endTransmission(false);
    Wire.requestFrom((int)tmpAddr, 2, true);
    if (Wire.available() >= 2) {
      int16_t rawT = (Wire.read() << 8) | Wire.read();
      tempC = (float)rawT * 0.0078125f;
    }
  }
}

String serializeRawPacket(const RawTelemetryPacket& p) {
  char buf[384];
  snprintf(buf, sizeof(buf),
    "{\"deviceSerial\":\"%s\",\"sheepTag\":\"%s\",\"sheepName\":\"%s\","
    "\"sequenceNumber\":%lu,\"timestamp\":\"%s\","
    "\"accelX\":%.4f,\"accelY\":%.4f,\"accelZ\":%.4f,"
    "\"gyroX\":%.4f,\"gyroY\":%.4f,\"gyroZ\":%.4f,"
    "\"temperatureCelsius\":%.2f,\"batteryPercentage\":%d,"
    "\"batteryVoltage\":%.2f,\"wifiRssi\":%d,\"isBuffered\":%s}",
    DEVICE_SERIAL, SHEEP_TAG, SHEEP_NAME, p.seq, p.timestampIso,
    p.ax, p.ay, p.az, p.gx, p.gy, p.gz,
    p.temp, p.batteryPct, p.batteryVolt, p.rssi,
    p.isBuffered ? "true" : "false");
  return String(buf);
}

void pushTelemetryHttp(const RawTelemetryPacket& p) {
  if (WiFi.status() != WL_CONNECTED) {
    RawTelemetryPacket buffered = p;
    buffered.isBuffered = true;
    queuePacket(buffered);
    return;
  }

  while (bufferCount > 0 && WiFi.status() == WL_CONNECTED) {
    RawTelemetryPacket queued;
    if (dequeuePacket(queued)) {
      HTTPClient httpFlush;
      httpFlush.begin(KURISTRA_API_URL);
      httpFlush.addHeader("Content-Type", "application/json");
      httpFlush.POST(serializeRawPacket(queued));
      httpFlush.end();
    }
  }

  HTTPClient http;
  http.begin(KURISTRA_API_URL);
  http.setReuse(true);
  http.addHeader("Content-Type", "application/json");
  int httpCode = http.POST(serializeRawPacket(p));
  if (httpCode > 0) {
    Serial.printf("[HTTP] POST %d\n", httpCode);
  } else {
    Serial.printf("[HTTP ERR] %d (buffered)\n", httpCode);
    RawTelemetryPacket buffered = p;
    buffered.isBuffered = true;
    queuePacket(buffered);
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n=== KURISTRA ICM-20948 + TMP117 NODE ===");
  initSensors();

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.persistent(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.printf("[Wi-Fi] Connecting to %s", WIFI_SSID);
  int retries = 0;
  while (WiFi.status() != WL_CONNECTED && retries < 25) {
    delay(400);
    Serial.print(".");
    retries++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\n[Wi-Fi] Connected! IP: %s | RSSI: %d dBm\n",
      WiFi.localIP().toString().c_str(), WiFi.RSSI());
    configTime(0, 0, "pool.ntp.org", "time.google.com");
  } else {
    Serial.println("\n[Wi-Fi] Offline — buffering packets in SRAM.");
  }
}

void loop() {
  unsigned long currentMillis = millis();
  if (currentMillis - lastTransmitTime >= TELEMETRY_INTERVAL_MS) {
    lastTransmitTime = currentMillis;
    sequenceNumber++;
    readRawSensors();

    RawTelemetryPacket packet;
    memset(&packet, 0, sizeof(packet));
    packet.seq = sequenceNumber;
    strncpy(packet.timestampIso, getIsoUtcTimestamp().c_str(), sizeof(packet.timestampIso) - 1);
    packet.ax = ax; packet.ay = ay; packet.az = az;
    packet.gx = gx; packet.gy = gy; packet.gz = gz;
    packet.temp = tempC;
    packet.batteryVolt = batteryVolt;
    packet.batteryPct = batteryPct;
    packet.rssi = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : -65;
    packet.isBuffered = false;

    Serial.println(serializeRawPacket(packet));
    pushTelemetryHttp(packet);
  }
}
