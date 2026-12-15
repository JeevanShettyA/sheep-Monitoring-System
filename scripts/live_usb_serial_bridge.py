#!/usr/bin/env python3
"""
Kuristra Wearable Node - USB Serial to Gateway Bridge

Connects to your ESP32 or wearable device over USB Serial (COM port),
reads the live sensor data lines, displays the detected motion state
(Stationary in single place vs Light movements vs Walking), and forwards
the telemetry directly into the Kuristra backend at http://localhost:3000/api/telemetry/push.
"""

import sys
import time
import json
import argparse
import urllib.request
import urllib.error

import http.client
from urllib.parse import urlparse

try:
    import serial
    import serial.tools.list_ports
    HAS_SERIAL = True
except ImportError:
    HAS_SERIAL = False

DEFAULT_GATEWAY_URL = "http://localhost:3001/api/telemetry/push"
DEFAULT_BAUD = 115200

_http_conn = None
_last_host = None

def list_available_ports():
    if not HAS_SERIAL:
        print("[Notice] 'pyserial' package not installed. Run: pip install pyserial")
        return []
    ports = serial.tools.list_ports.comports()
    return [p.device for p in ports]

def forward_to_gateway(url: str, payload_dict: dict) -> bool:
    global _http_conn, _last_host
    try:
        parsed = urlparse(url)
        host = parsed.netloc or "localhost:3000"
        path = parsed.path or "/api/telemetry/push"

        if _http_conn is None or _last_host != host:
            _http_conn = http.client.HTTPConnection(host, timeout=1.5)
            _last_host = host

        data = json.dumps(payload_dict)
        headers = {
            "Content-Type": "application/json",
            "Connection": "keep-alive"
        }
        _http_conn.request("POST", path, body=data, headers=headers)
        resp = _http_conn.getresponse()
        resp.read()  # drain response body
        return resp.status in (200, 201)
    except Exception:
        if _http_conn:
            try:
                _http_conn.close()
            except Exception:
                pass
            _http_conn = None
        return False

def main():
    parser = argparse.ArgumentParser(description="Kuristra USB Serial Device Bridge")
    parser.add_argument("--port", type=str, default=None, help="COM port (e.g. COM3, COM4, or /dev/ttyUSB0)")
    parser.add_argument("--baud", type=int, default=DEFAULT_BAUD, help="Baud rate (default: 115200)")
    parser.add_argument("--url", type=str, default=DEFAULT_GATEWAY_URL, help="Kuristra Gateway Telemetry API URL")
    args = parser.parse_args()

    print("\n" + "=" * 65)
    print("  KURISTRA LIVE USB SERIAL TELEMETRY BRIDGE")
    print(f"  Target Gateway: {args.url}")
    print("=" * 65)

    if not HAS_SERIAL:
        print("\n[Error] The 'pyserial' package is required for USB serial reading.")
        print("Please install it in your terminal:")
        print("    pip install pyserial\n")
        sys.exit(1)

    available = list_available_ports()
    if not available:
        print("[Warning] No USB Serial COM ports detected.")
        print("Please connect your ESP32 / watch via USB cable and re-run.")
        sys.exit(1)

    port = args.port
    if not port:
        # Pick first available or let user select
        port = available[0]
        print(f"[Auto-Detect] Found available ports: {available}")
        print(f"[Auto-Detect] Selecting {port} (Use --port to override)\n")

    try:
        ser = serial.Serial(port, args.baud, timeout=1.0)
        print(f"[Connected] Listening on {port} @ {args.baud} baud...")
        print("[Instructions] Keep device in a single place to observe RESTING, or move gently for LIGHT MOVEMENT.\n")
    except Exception as e:
        print(f"[Connection Error] Could not open {port}: {e}")
        sys.exit(1)

    count = 0
    try:
        while True:
            line = ser.readline().decode("utf-8", errors="ignore").strip()
            if not line:
                continue

            # Look for JSON payload from device
            if line.startswith("{") and line.endswith("}"):
                try:
                    payload = json.loads(line)
                    count += 1
                    
                    # Forward to Kuristra
                    success = forward_to_gateway(args.url, payload)
                    status_str = "PUSHED OK -> KURISTRA" if success else "GATEWAY OFFLINE"

                    act = payload.get("detectedActivity", "UNKNOWN")
                    state = payload.get("motionState", "")
                    intensity = payload.get("movementIntensity", 0.0)
                    temp = payload.get("temperatureCelsius", 0.0)
                    tag = payload.get("sheepTag", "KUR-001")

                    print(f"[{count:04d}] Tag: {tag} | State: {act:8s} | DynMove: {intensity:.3f} | Temp: {temp:.1f}°C | {status_str}")
                    if state:
                        print(f"       -> Details: {state}")
                except json.JSONDecodeError:
                    print(f"[RAW] {line}")
            else:
                # Debug print raw logs from device setup
                print(f"[DEVICE LOG] {line}")

    except KeyboardInterrupt:
        print("\n[Bridge] Stopping serial bridge. Exiting gracefully.")
    finally:
        ser.close()

if __name__ == "__main__":
    main()

