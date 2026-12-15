#pragma once

// ============================================================
// ESP32-C3 COLLAR HARDWARE CONFIGURATION
// ============================================================

// Unique Hardware Serial (or obtained via ESP.getEfuseMac())
#define DEVICE_SERIAL "ESP32-C3-001"
#define FIRMWARE_VERSION "v1.2.0"

// Farm Identification & Assigned Sheep Tag
#define DEFAULT_FARM_ID "HVP-01"
#define SHEEP_TAG "SHP-101"

// Mobile Hotspot / Wi-Fi Credentials
#define WIFI_SSID "Field_Hotspot"
#define WIFI_PASSWORD "PasturePass2026"

// MQTT Broker Configuration (Raspberry Pi 5 IP or local server IP)
#define MQTT_BROKER_HOST "192.168.43.10"
#define MQTT_BROKER_PORT 1883
#define MQTT_USER "device_001"
#define MQTT_PASS "backend_secure_mqtt_pass"

// I2C Pin Assignments for ESP32-C3
#define PIN_I2C_SDA 4
#define PIN_I2C_SCL 5

// Battery ADC Measurement Pin (Voltage Divider: 100k / 100k)
#define PIN_BATTERY_ADC 0

// Sampling Durations (Milliseconds)
#define TELEMETRY_INTERVAL_MS 5000
#define HEARTBEAT_INTERVAL_MS 30000

// Offline Ring Buffer Capacity
#define OFFLINE_BUFFER_CAPACITY 120 // Buffers up to 10 minutes of offline telemetry

