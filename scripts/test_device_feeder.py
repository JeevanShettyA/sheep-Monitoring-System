#!/usr/bin/env python3
"""
Kuristra Live Device Feeder & Motion Detector Tester

Simulates or tests real-time telemetry streaming to Kuristra:
  - Stationary: device kept in a single place (zero dynamic movement, ~1.0g static gravity)
  - Light: simple and light movements (gentle handling, small nudges, subtle tilt)
  - Walking: active movement / walking
  - Interactive: live key controls to switch states on the fly!
"""

import sys
import time
import json
import math
import random
import argparse
import urllib.request
import urllib.error

import http.client
from urllib.parse import urlparse

GATEWAY_URL = "http://localhost:3001/api/telemetry/push"

_conn = None
_last_host = None

def send_telemetry(payload: dict) -> bool:
    global _conn, _last_host
    try:
        parsed = urlparse(GATEWAY_URL)
        host = parsed.netloc or "localhost:3000"
        path = parsed.path or "/api/telemetry/push"

        if _conn is None or _last_host != host:
            _conn = http.client.HTTPConnection(host, timeout=2.0)
            _last_host = host

        data = json.dumps(payload)
        headers = {
            "Content-Type": "application/json",
            "Connection": "keep-alive"
        }
        _conn.request("POST", path, body=data, headers=headers)
        resp = _conn.getresponse()
        raw_body = resp.read().decode("utf-8")

        if resp.status in (200, 201):
            body = json.loads(raw_body)
            act = body.get("detectedActivity", "UNKNOWN")
            desc = body.get("motionState", "")
            metrics = body.get("metrics", {})
            print(f"[{payload['sequenceNumber']:03d}] Sent -> Detected: [{act:14s}] | DynMov: {metrics.get('dynamicMovement', 0.0):.3f} | {desc}", flush=True)
            return True
        else:
            print(f"[Error] HTTP {resp.status}: {raw_body}", flush=True)
            return False
    except Exception as e:
        if _conn:
            try:
                _conn.close()
            except Exception:
                pass
            _conn = None
        print(f"[Error] Ingestion failed: {e}. Is Kuristra backend running at {GATEWAY_URL}?", flush=True)
        return False

def generate_telemetry(mode: str, seq: int) -> dict:
    t = time.time()
    
    if mode in ("table", "lost"):
        # Sensor kept on table or lost: ambient room temperature (< 25°C) & zero dynamic motion
        ax = random.uniform(-0.003, 0.003)
        ay = random.uniform(-0.003, 0.003)
        az = 0.999 + random.uniform(-0.002, 0.002)
        gx = random.uniform(-0.002, 0.002)
        gy = random.uniform(-0.002, 0.002)
        gz = random.uniform(-0.002, 0.002)
        temp = 22.4 + random.uniform(-0.05, 0.05)

    elif mode == "grazing":
        # Pasture grazing: downward neck pitch (-25 deg) & cyclic biting tremors
        ax = random.uniform(-0.05, 0.05)
        ay = -0.420 + math.sin(t * 3.0) * 0.04 # head down pitch ~ -25°
        az = 0.900 + random.uniform(-0.02, 0.02)
        gx = random.uniform(-0.15, 0.15)
        gy = math.sin(t * 3.0) * 0.15 # bite oscillation
        gz = math.cos(t * 1.5) * 0.22 # lateral foraging sweep
        temp = 35.4 + random.uniform(-0.1, 0.1)

    elif mode == "ruminating":
        # Rumination: stationary posture with cyclic cud chewing (1.0 Hz) & neutral pitch
        chew = math.sin(t * 2 * math.pi * 1.0) * 0.02
        ax = random.uniform(-0.01, 0.01) + chew
        ay = -0.040 + random.uniform(-0.01, 0.01)
        az = 0.995 + chew * 0.5
        gx = chew * 1.2
        gy = random.uniform(-0.02, 0.02)
        gz = chew * 0.8
        temp = 36.2 + random.uniform(-0.1, 0.1)

    elif mode == "trough":
        # Trough feeding: horizontal head pitch (-7 deg) & oral concentrate ingestion
        ax = random.uniform(-0.03, 0.03)
        ay = -0.125 + random.uniform(-0.02, 0.02) # pitch ~ -7°
        az = 0.990 + random.uniform(-0.02, 0.02)
        gx = random.uniform(-0.08, 0.08)
        gy = random.uniform(-0.06, 0.06)
        gz = random.uniform(-0.09, 0.09)
        temp = 36.0 + random.uniform(-0.1, 0.1)

    elif mode == "drinking":
        # Drinking: head lowered (-25 deg) with near-zero rotational search movement
        ax = random.uniform(-0.005, 0.005)
        ay = -0.420 + random.uniform(-0.005, 0.005)
        az = 0.905 + random.uniform(-0.005, 0.005)
        gx = random.uniform(-0.008, 0.008) # extremely calm rotational state
        gy = random.uniform(-0.005, 0.005)
        gz = random.uniform(-0.007, 0.007)
        temp = 35.2 + random.uniform(-0.1, 0.1)

    elif mode == "scratching":
        # Scratching: asymmetric lateral hoof vibration on X-axis (6.5 Hz)
        scratch = math.sin(t * 2 * math.pi * 6.5) * 0.85
        ax = scratch
        ay = -0.120 + random.uniform(-0.03, 0.03)
        az = 1.150 + random.uniform(-0.05, 0.05)
        gx = scratch * 3.2 # intense lateral angular rate
        gy = random.uniform(-0.4, 0.4)
        gz = random.uniform(-0.6, 0.6)
        temp = 36.0 + random.uniform(-0.1, 0.1)

    elif mode == "headshake":
        # Head shaking: violent bilateral torsional oscillation
        shake = math.sin(t * 2 * math.pi * 8.0) * 0.95
        ax = random.uniform(-0.1, 0.1)
        ay = shake
        az = 1.250 + random.uniform(-0.1, 0.1)
        gx = random.uniform(-0.4, 0.4)
        gy = shake * 6.2 # high velocity torsional yaw/pitch
        gz = shake * 4.5
        temp = 36.5 + random.uniform(-0.1, 0.1)

    elif mode == "lying":
        # Lying recumbent: lateral roll tilt (roll ~ 38 deg)
        ax = 0.620 + random.uniform(-0.01, 0.01) # roll offset
        ay = -0.080 + random.uniform(-0.01, 0.01)
        az = 0.780 + random.uniform(-0.01, 0.01)
        gx = random.uniform(-0.003, 0.003)
        gy = random.uniform(-0.003, 0.003)
        gz = random.uniform(-0.003, 0.003)
        temp = 35.8 + random.uniform(-0.1, 0.1)

    elif mode in ("fall", "drop"):
        # Sudden Fall & Floor Drop Event Sequence:
        # Phase 1: Steady linear baseline
        # Phase 2: Free-fall microgravity drop (< 0.35g)
        # Phase 3: Deceleration floor impact shock (> 3.5g)
        # Phase 4: Ground resting immobility (tilted roll on floor, ambient temp)
        sub_cycle = seq % 10
        if sub_cycle < 3:
            # Steady linear motion before falling
            ax = 0.02 + random.uniform(-0.01, 0.01)
            ay = 0.08 + random.uniform(-0.01, 0.01)
            az = 0.995 + random.uniform(-0.01, 0.01)
            gx = random.uniform(-0.02, 0.02)
            gy = random.uniform(-0.02, 0.02)
            gz = random.uniform(-0.02, 0.02)
            temp = 35.6
        elif sub_cycle == 3:
            # Free-fall weightlessness drop (near 0g)
            ax = 0.05 + random.uniform(-0.01, 0.01)
            ay = 0.04 + random.uniform(-0.01, 0.01)
            az = 0.12 + random.uniform(-0.02, 0.02)
            gx = 0.45
            gy = 0.62
            gz = 0.35
            temp = 35.2
        elif sub_cycle == 4:
            # Deceleration floor impact spike (high-g shock)
            ax = 1.95
            ay = 1.15
            az = 3.85
            gx = 4.25
            gy = 5.15
            gz = 3.10
            temp = 34.5
        else:
            # Post-fall floor immobility (collar rolled on floor, ambient temp)
            ax = 0.985 + random.uniform(-0.002, 0.002)
            ay = 0.015 + random.uniform(-0.002, 0.002)
            az = 0.115 + random.uniform(-0.002, 0.002)
            gx = 0.0
            gy = 0.0
            gz = 0.0
            temp = 22.8

    elif mode == "standing":
        # Standing rest: upright posture on hooves
        ax = random.uniform(-0.01, 0.01)
        ay = -0.018 + random.uniform(-0.005, 0.005)
        az = 0.998 + random.uniform(-0.005, 0.005)
        gx = random.uniform(-0.002, 0.002)
        gy = random.uniform(-0.002, 0.002)
        gz = random.uniform(-0.002, 0.002)
        temp = 35.5 + random.uniform(-0.1, 0.1)

    elif mode == "animal_resting":
        # Living sheep resting with respiration
        ax = random.uniform(-0.015, 0.015)
        ay = random.uniform(-0.015, 0.015)
        az = 0.990 + math.sin(t * 0.8) * 0.012
        gx = random.uniform(-0.01, 0.01)
        gy = random.uniform(-0.01, 0.01)
        gz = random.uniform(-0.01, 0.01)
        temp = 35.8 + random.uniform(-0.1, 0.1)

    elif mode == "stationary":
        ax = random.uniform(-0.005, 0.005)
        ay = random.uniform(-0.005, 0.005)
        az = 0.998 + random.uniform(-0.003, 0.003)
        gx = random.uniform(-0.005, 0.005)
        gy = random.uniform(-0.005, 0.005)
        gz = random.uniform(-0.005, 0.005)
        temp = 22.0

    elif mode == "light":
        wobble = math.sin(t * 1.5) * 0.12
        ax = wobble + random.uniform(-0.03, 0.03)
        ay = math.cos(t * 1.2) * 0.09 + random.uniform(-0.02, 0.02)
        az = 0.98 + random.uniform(-0.04, 0.04)
        gx = math.sin(t * 1.8) * 0.15 + random.uniform(-0.03, 0.03)
        gy = math.cos(t * 1.8) * 0.12 + random.uniform(-0.03, 0.03)
        gz = random.uniform(-0.05, 0.05)
        temp = 23.5 + random.uniform(-0.1, 0.1)

    elif mode == "walking":
        gait = math.sin(t * 2 * math.pi * 1.5)
        ax = math.sin(t * 2 * math.pi * 0.75) * 0.25
        ay = gait * 0.45 + 0.15
        az = 1.0 + (gait * 0.4)
        gx = gait * 0.8
        gy = math.cos(t * 2 * math.pi * 1.5) * 0.6
        gz = math.sin(t * 2 * math.pi * 0.75) * 0.4
        temp = 36.8 + random.uniform(-0.1, 0.1)

    elif mode == "running":
        gait = math.sin(t * 2 * math.pi * 3.0)
        ax = gait * 0.8
        ay = math.cos(t * 2 * math.pi * 3.0) * 1.2
        az = 1.0 + (gait * 1.5)
        gx = gait * 2.2
        gy = math.cos(t * 2 * math.pi * 3.0) * 1.8
        gz = gait * 1.0
        temp = 38.2 + random.uniform(-0.1, 0.1)

    else:
        ax, ay, az = 0.0, 0.0, 1.0
        gx, gy, gz = 0.0, 0.0, 0.0
        temp = 25.0

    return {
        "deviceSerial": "ESP32-COLLAR-01",
        "sheepTag": "KUR-001",
        "sheepName": "Kuristra Live Sheep",
        "sequenceNumber": seq,
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "accelX": round(ax, 3),
        "accelY": round(ay, 3),
        "accelZ": round(az, 3),
        "gyroX": round(gx, 3),
        "gyroY": round(gy, 3),
        "gyroZ": round(gz, 3),
        "temperatureCelsius": round(temp, 2),
        "batteryPercentage": 96,
        "batteryVoltage": 4.12,
        "wifiRssi": -54
    }

ALL_AVAILABLE_MODES = [
    "fall", "table", "light", "standing", "grazing", "trough",
    "drinking", "walking", "running", "scratching", "headshake",
    "lying", "ruminating"
]

def main():
    parser = argparse.ArgumentParser(description="Kuristra Device Telemetry Feeder")
    parser.add_argument("--mode", type=str, default="suite",
                        choices=["fall", "drop", "table", "lost", "grazing", "ruminating", "walking", "running", "standing", "lying", "trough", "drinking", "scratching", "headshake", "light", "cycle", "suite"],
                        help="Telemetry activity mode to simulate and test")
    parser.add_argument("--rate", type=float, default=1.0, help="Publish rate in seconds (default: 1.0s)")
    parser.add_argument("--count", type=int, default=30, help="Number of telemetry packets to send (default: 30, 0 for infinite)")
    args = parser.parse_args()

    print("\n" + "=" * 65, flush=True)
    print("  KURISTRA REFINED MULTI-ACTIVITY TELEMETRY FEEDER", flush=True)
    print(f"  Mode: {args.mode.upper()} | Rate: {args.rate}s | Target: {GATEWAY_URL}", flush=True)
    print("=" * 65 + "\n", flush=True)

    seq = 0
    suite_idx = 0

    try:
        while True:
            seq += 1
            current_mode = args.mode
            if args.mode in ("cycle", "suite"):
                current_mode = ALL_AVAILABLE_MODES[suite_idx % len(ALL_AVAILABLE_MODES)]
                if seq % 3 == 0:
                    suite_idx += 1
                    print(f"\n---> [Transitioning Scenario] -> {current_mode.upper()} <---")

            payload = generate_telemetry(current_mode, seq)
            send_telemetry(payload)

            if args.count > 0 and seq >= args.count:
                break

            time.sleep(args.rate)

    except KeyboardInterrupt:
        print("\n[Feeder] Terminated by user.")

    print(f"\n[Done] Successfully transmitted {seq} telemetry frames.")

if __name__ == "__main__":
    main()

