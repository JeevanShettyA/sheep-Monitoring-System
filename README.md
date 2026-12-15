# Smart Sheep Monitoring and Farm Management Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-v22%20LTS-223A5E?logo=node.js)](https://nodejs.org/)
[![Fastify](https://img.shields.io/badge/Fastify-v5-355982?logo=fastify)](https://fastify.dev/)
[![React](https://img.shields.io/badge/React-18-4D79A8?logo=react)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-6E9ECC?logo=postgresql)](https://www.postgresql.org/)
[![Mosquitto](https://img.shields.io/badge/MQTT-Mosquitto%20QoS%201-9FC0E3?logo=eclipse-mosquitto)](https://mosquitto.org/)
[![Hardware](https://img.shields.io/badge/Hardware-Raspberry%20Pi%205%20%2B%20ESP32--C3-223A5E)](https://www.raspberrypi.com/)

A modular, production-oriented IoT and Farm Management Platform engineered for pastoral sheep health monitoring, kinematic behavioural classification, thermal trend monitoring, and multi-year welfare analytics.

Designed to operate seamlessly on a **Raspberry Pi 5** central gateway connected to wearable **ESP32-C3** collars deployed across paddocks via a mobile Wi-Fi hotspot or farm LAN.

---

## 1. System Architecture

```
 +-------------------------------------------------------------------------+
 |                      PASTURE WEARABLE COLLAR FLEET                      |
 |                                                                         |
 |   [ESP32-C3]                                                            |
 |   ├── ICM-20948 9-Axis IMU (Dynamic Jerk, Pitch, Roll, Acceleration)    |
 |   ├── TMP117 Precision Sensor (High-accuracy collar contact temp)       |
 |   ├── LiPo Battery ADC (Voltage / Percentage fuel gauge)                |
 |   └── Offline RAM/Flash Ring Buffer (120 sample hotspot dropout cache)  |
 +------------------------------------+------------------------------------+
                                      |
                            Wi-Fi QoS 1 / LWT
                         (Mobile Hotspot or LAN)
                                      |
                                      v
 +------------------------------------+------------------------------------+
 |             CENTRAL GATEWAY / SERVER (Raspberry Pi 5)                   |
 |                                                                         |
 |  [Eclipse Mosquitto Broker] (Port 1883)                                 |
 |    └── Topics: farm/{farmId}/sheep/{sheepTag}/telemetry                 |
 |                                                                         |
 |  [Node.js Fastify Monolith Engine] (Port 3001)                          |
 |    ├── Zod Ingestion Validation & Sequence Tracking                     |
 |    ├── Kinematic Behaviour Classifier (Grazing, Walking, Resting, ...)  |
 |    ├── Alert Cooldown & Automated State Transitions                     |
 |    ├── WebSocket Hub (/ws - Live Telemetry Broadcast)                   |
 |    ├── OpenAPI / Swagger Gateway (/documentation)                       |
 |    └── Drizzle ORM Multi-Engine (PostgreSQL 16 / Embedded PGlite)       |
 |                                                                         |
 |  [PostgreSQL Database]                                                  |
 |    └── 21 Normalized Tables: multi-year telemetry, monthly reports,      |
 |        device assignment history, alerts, audit trails                  |
 |                                                                         |
 |  [Nginx Reverse Proxy & React Dashboard] (Port 80 / 5173)              |
 |    └── Premium 13-Module Dashboard (Navy/Steel Blue Theme)              |
 +------------------------------------+------------------------------------+
                                      |
                                  WebSocket
                                      |
                                      v
 [Desktop & Mobile Browser: Real-time Telemetry, Monthly Audits, Welfare]
```

---

## 2. Palette & Visual Identity

Engineered strictly following the design specification:

| Role | Color Name | Hex Code | Purpose |
|---|---|---|---|
| Primary | Navy 800 | `#223A5E` | Sidebar, primary headers, card accents |
| Secondary | Navy 700 | `#355982` | Active navigation states, secondary headers |
| Steel | Steel Blue | `#4D79A8` | Chart axes, badges, subtitle labels |
| Primary Blue | Brand Blue | `#6E9ECC` | Visual highlights, active icons |
| Light Blue | Light Blue | `#9FC0E3` | Muted indicators, chip backgrounds |
| Pale Blue | Pale Blue | `#D0E1F2` | Borders, subtle dividers, pill tags |
| Background | Soft Ice | `#F3F8FD` | Clean, spacious background |
| White | Pure White | `#FFFFFF` | Card containers, modals, table surfaces |

---

## 3. Sensor Principles & Veterinary Disclaimers

### ICM-20948 9-Axis IMU
Measures 3-axis linear acceleration, angular velocity, and geomagnetic field.
- **Dynamic Movement Intensity:** Calculated via $\sqrt{a_x^2 + a_y^2 + a_z^2} - 1.0g + 0.3 \cdot |\omega|$
- **Pitch & Roll:** Derived via trigonometric arc-tangents to identify head-down grazing posture vs. lying on side.
- **Grazing Heuristic:** Downward pitch ($\theta < -15^\circ$) combined with sustained low-amplitude rhythmic foraging movements.
- **Unknown Category:** When confidence is $<60\%$, the classifier labels the state as `UNKNOWN` to prevent erroneous records.

### TMP117 Temperature Sensor
High-precision sensor ($\pm 0.1^\circ\text{C}$ accuracy) mounted in collar housing.
- **Physical Sensor Notice:** Measures surface contact temperature at the collar/wool interface.
- **Veterinary Disclaimer:** Values are labelled as **monitoring observations and risk flags**, never as core veterinary diagnostic temperatures. Changes in sun radiation, ambient weather, fleece density, and collar tightness affect skin contact readings.

---

## 4. Mobile Hotspot & Network Architecture

During field deployment, devices connect to a shared mobile phone hotspot or portable router:
```
Mobile Phone Hotspot (e.g. 192.168.43.1)
  ├── Raspberry Pi 5 Gateway (e.g. 192.168.43.10)
  ├── ESP32-C3 Collars (e.g. 192.168.43.100 - 192.168.43.150)
  └── Field Technician Laptop / Tablet (e.g. 192.168.43.20)
```

### Hotspot Client Isolation Troubleshooting
> [!IMPORTANT]
> Some mobile operating systems enable **AP / Client Isolation** by default on Wi-Fi hotspots, preventing connected clients from talking directly to each other.
> - **Android:** In *Personal Hotspot* settings, ensure *Client Isolation* or *Manage Devices* allows peer-to-peer communication.
> - **iPhone:** Wi-Fi hotspot peer-to-peer traffic works over local subnet (`172.20.10.x`), but connecting via a dedicated portable travel router (GL.iNet, TP-Link) is recommended for production 50-head herds.
> - **Offline Buffer Recovery:** If the hotspot drops, ESP32-C3 collars store readings in their local ring buffer (`OfflineRingBuffer`). Once reconnected, all buffered samples are transmitted with `isBuffered: true` and sequence timestamps.

---

## 5. Quick Start (Development Laptop)

The platform is engineered so developers can start developing **immediately without installing external PostgreSQL or Mosquitto**, thanks to the integrated embedded PostgreSQL WASM engine (`PGlite`)!

### Prerequisites
- Node.js v20+ LTS (Tested on v24.18)
- npm v10+

### Step 1: Install Dependencies
```bash
# In backend
cd backend
npm install

# In frontend
cd ../frontend
npm install
```

### Step 2: Database Migration & Seed
```bash
cd backend
npm run db:migrate
npm run db:seed
```
*Creates all 21 normalized tables, demo users across 5 roles, 12 registered sheep, 12 paired ESP32-C3 collars, historical telemetry, and past monthly reports.*

### Step 3: Run Backend & Frontend Concurrently
**Terminal 1 (Backend):**
```bash
cd backend
npm run dev
```
*Backend starts on `http://localhost:3001` with Swagger documentation at `http://localhost:3001/documentation`.*

**Terminal 2 (Frontend):**
```bash
cd frontend
npm run dev
```
*Frontend opens on `http://localhost:5173`.*

**Terminal 3 (Optional Device Simulator):**
```bash
cd backend
npm run simulator
```
*Simulates 12 active ESP32-C3 collars transmitting live IMU, TMP117, and battery packets.*

### Demo Credentials
| Role | Email | Password |
|---|---|---|
| Super Admin | `admin@smartsheep.io` | `Password123!` |
| Farm Owner / Admin | `farmadmin@smartsheep.io` | `Password123!` |
| Farm Livestock Manager | `manager@smartsheep.io` | `Password123!` |
| Veterinary Viewer | `vet@smartsheep.io` | `Password123!` |
| Field Worker | `worker@smartsheep.io` | `Password123!` |

---

## 6. Raspberry Pi 5 Production Deployment

### Option A: Docker Compose (Recommended)
1. Install Docker & Docker Compose on Raspberry Pi OS 64-bit:
```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker pi
```
2. Clone repository & start container stack:
```bash
git clone https://github.com/your-org/sheep-monitoring.git
cd sheep-monitoring
docker compose up -d --build
```
3. Access dashboard at `http://<raspberry_pi_ip>`.

### Option B: Native Systemd Service
Run the automated installation script:
```bash
cd infrastructure/systemd
chmod +x deploy-pi5.sh
./deploy-pi5.sh
```

---

## 7. Navigation & Dashboard Modules

1. **Overview:** Complete pastoral KPI cards, 24-hour herd temperature area chart, live activity donut, latest sensor stream.
2. **Live Monitoring:** Real-time sheep grid updating via WebSocket without page refresh. Status pills for Grazing, Walking, Resting, Lying, Standing, Running, Unknown.
3. **Sheep Management:** Ear tag identification, pedigree records, breed & gender filtering, paddock assignment, and collar pairing.
4. **Activity Monitoring:** Duration aggregates (hours/minutes), stacked timeline charts, and heuristic grazing breakdown.
5. **Temperature Monitoring:** TMP117 high-precision time series, min/max thermal bands, and sheep variance rankings with veterinary disclaimers.
6. **Health Alerts:** Severity classification (Critical, High, Medium, Low), one-click acknowledgement, and resolution modal with clinical notes.
7. **Devices:** ESP32-C3 hardware serials, battery voltage curves, Wi-Fi RSSI signal strength, and firmware versions.
8. **Historical Records:** Dynamic month selector (dynamically computed from stored records), daily breakdowns, year-by-year comparisons, and paginated sensor queries.
9. **Monthly Reports:** Compiles reproducible monthly welfare audits. Exports downloadable **CSV**, **JSON**, and printable **PDF** summary views.
10. **Analytics:** Herd-wide kinematic correlation (Movement intensity vs. collar temperature) and battery discharge lifespan projections.
11. **Farm Management:** Grazing paddock boundaries, capacity limits, and GPS enclosure configuration.
12. **Notifications:** Real-time hardware notifications and user digest preferences.
13. **Settings:** Administrator configuration of temperature thresholds, device offline timeouts (default 120s), low battery triggers, and raw telemetry retention policies.

---

## 8. Automated Testing

All modules have dedicated integration tests with Vitest:
```bash
cd backend
npm test
```
**Test Coverage Includes:**
- Health check & system uptime
- JWT authentication & role-based access control
- Farms & enclosure querying
- Sheep registration & individual profile retrieval
- Real-time dashboard overview metrics
- Dynamic available historical month generator
- Monthly deep daily breakdown
- Reproducible monthly report compilation & CSV export
- Alert acknowledgement & event timeline logging

---

## 9. Firmware (ESP32-C3) Compilation

Located in `firmware/esp32-c3/`:
- Configured for PlatformIO (`platformio.ini`)
- To build and flash onto ESP32-C3 collar:
```bash
cd firmware/esp32-c3
pio run -t upload
```

---

## 10. License
Distributed under the MIT License. Built for modern pastoral IoT, livestock welfare research, and farm operations.

