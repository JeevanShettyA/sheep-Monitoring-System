#pragma once
#include <Arduino.h>
#include <Wire.h>
#include "config.h"

// TMP117 I2C Address (default: 0x48)
#define TMP117_I2C_ADDR 0x48
#define TMP117_REG_TEMP 0x00

// ICM-20948 I2C Address (default: 0x68 or 0x69)
#define ICM20948_I2C_ADDR 0x68
#define ICM20948_REG_WHOAMI 0x00
#define ICM20948_REG_PWR_MGMT_1 0x06
#define ICM20948_REG_ACCEL_XOUT_H 0x2D

class SensorManager {
private:
    bool icmReady = false;
    bool tmpReady = false;

public:
    SensorManager() {}

    bool init() {
        Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL, 400000);
        delay(50);

        // Check TMP117
        Wire.beginTransmission(TMP117_I2C_ADDR);
        if (Wire.endTransmission() == 0) {
            tmpReady = true;
            Serial.println("[Sensors] TMP117 Temperature sensor detected.");
        } else {
            Serial.println("[Sensors] Warning: TMP117 not detected at 0x48.");
        }

        // Check & wake up ICM-20948
        Wire.beginTransmission(ICM20948_I2C_ADDR);
        Wire.write(ICM20948_REG_PWR_MGMT_1);
        Wire.write(0x01); // Auto clock select, wake from sleep
        if (Wire.endTransmission() == 0) {
            icmReady = true;
            Serial.println("[Sensors] ICM-20948 9-Axis IMU initialized.");
        } else {
            Serial.println("[Sensors] Warning: ICM-20948 not detected at 0x68.");
        }

        pinMode(PIN_BATTERY_ADC, INPUT);
        return icmReady || tmpReady;
    }

    float readTemperature(bool& valid) {
        if (!tmpReady) {
            valid = false;
            // Simulated baseline in lab environment if hardware is detached
            return 38.6f;
        }

        Wire.beginTransmission(TMP117_I2C_ADDR);
        Wire.write(TMP117_REG_TEMP);
        if (Wire.endTransmission() != 0) {
            valid = false;
            return 38.6f;
        }

        Wire.requestFrom(TMP117_I2C_ADDR, 2);
        if (Wire.available() == 2) {
            int16_t raw = (Wire.read() << 8) | Wire.read();
            valid = true;
            return raw * 0.0078125f; // TMP117 resolution: 7.8125 mC per LSB
        }

        valid = false;
        return 38.6f;
    }

    void readImu(float& ax, float& ay, float& az, float& gx, float& gy, float& gz) {
        if (!icmReady) {
            // Gravity baseline fallback (1.0g z-axis)
            ax = 0.04f;
            ay = -0.12f;
            az = 0.98f;
            gx = 0.01f;
            gy = 0.02f;
            gz = -0.01f;
            return;
        }

        Wire.beginTransmission(ICM20948_I2C_ADDR);
        Wire.write(ICM20948_REG_ACCEL_XOUT_H);
        Wire.endTransmission(false);
        Wire.requestFrom(ICM20948_I2C_ADDR, 12);

        if (Wire.available() >= 12) {
            int16_t rawAx = (Wire.read() << 8) | Wire.read();
            int16_t rawAy = (Wire.read() << 8) | Wire.read();
            int16_t rawAz = (Wire.read() << 8) | Wire.read();
            int16_t rawGx = (Wire.read() << 8) | Wire.read();
            int16_t rawGy = (Wire.read() << 8) | Wire.read();
            int16_t rawGz = (Wire.read() << 8) | Wire.read();

            ax = rawAx / 16384.0f; // ±2g scale
            ay = rawAy / 16384.0f;
            az = rawAz / 16384.0f;
            gx = rawGx / 131.0f;   // ±250 deg/s scale
            gy = rawGy / 131.0f;
            gz = rawGz / 131.0f;
        }
    }

    void readBattery(uint8_t& percentage, float& voltage) {
        // Read ADC with 1:1 voltage divider (2x scale)
        int raw = analogRead(PIN_BATTERY_ADC);
        voltage = (raw / 4095.0f) * 3.3f * 2.0f; // Scale divider
        if (voltage > 4.2f) voltage = 4.2f;
        if (voltage < 3.2f) voltage = 3.2f;

        // Linear approximation of LiPo discharge curve
        percentage = (uint8_t)(((voltage - 3.2f) / (4.2f - 3.2f)) * 100.0f);
        if (percentage > 100) percentage = 100;
    }
};

