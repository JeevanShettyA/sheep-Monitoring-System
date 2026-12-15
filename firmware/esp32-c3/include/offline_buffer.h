#pragma once
#include <Arduino.h>
#include "config.h"

struct TelemetryPacket {
    uint32_t sequenceNumber;
    uint32_t timestampEpoch;
    float accelX;
    float accelY;
    float accelZ;
    float gyroX;
    float gyroY;
    float gyroZ;
    float temperatureCelsius;
    bool tempValid;
    uint8_t batteryPct;
    float batteryVolt;
    int8_t wifiRssi;
    bool isBuffered;
};

class OfflineRingBuffer {
private:
    TelemetryPacket buffer[OFFLINE_BUFFER_CAPACITY];
    int head = 0;
    int tail = 0;
    int count = 0;

public:
    OfflineRingBuffer() {}

    bool push(const TelemetryPacket& packet) {
        buffer[head] = packet;
        buffer[head].isBuffered = true;
        head = (head + 1) % OFFLINE_BUFFER_CAPACITY;

        if (count < OFFLINE_BUFFER_CAPACITY) {
            count++;
        } else {
            // Overwriting oldest entry to prevent RAM crash
            tail = (tail + 1) % OFFLINE_BUFFER_CAPACITY;
        }
        return true;
    }

    bool pop(TelemetryPacket& packet) {
        if (count == 0) return false;
        packet = buffer[tail];
        tail = (tail + 1) % OFFLINE_BUFFER_CAPACITY;
        count--;
        return true;
    }

    int size() const {
        return count;
    }

    bool isEmpty() const {
        return count == 0;
    }
};

