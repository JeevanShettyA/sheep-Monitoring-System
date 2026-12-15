# Kuristra Animal Observation & Video Synchronisation Protocol

## 1. Animal Welfare & Collar Fitting Guidelines

1. **Animal Ethics Compliance:**
   - All procedures must comply with international standards for the care and use of agricultural animals in research.
   - Non-invasive wearable collars only.
2. **Collar Specifications & Fitting:**
   - **Weight:** Total collar assembly (Seeed XIAO ESP32-C3, ICM-20948, TMP117, 1000 mAh LiPo battery, 3D printed water-resistant IP65 enclosure) must weigh $< 180\text{ grams}$ ($<0.3\%$ of adult sheep body weight).
   - **Harness Placement:** Securely fitted to the upper ventral/lateral neck.
   - **Two-Finger Clearance Rule:** Ensure two fingers can easily pass between collar webbing and the animal's neck. Must never impede breathing, chewing, or bolus regurgitation.
   - **Acclimatization:** Deploy dummy collars for at least 24 hours prior to data collection so animals return to natural baseline behavior.

---

## 2. Video Recording and Time Synchronization

To establish uncompromised ground truth, sensor telemetry and high-definition video must be synchronized to within $\pm 50\text{ ms}$.

### 2.1 Optical & Physical Sync Marker
1. **Hardware LED Pulse:** The ESP32-C3 pulses an external high-brightness LED at exact monotonic microsecond timestamp $t_0$, positioned directly in view of the recording camera at session commencement.
2. **Physical Impulse Tap:** The field observer gently taps the collar enclosure three times in clear view of the camera. The sharp acceleration spikes recorded on $A_x, A_y, A_z$ are matched to the video contact frames.
3. **UTC NTP Synchronization:** At session start while on Wi-Fi, the ESP32-C3 synchronizes its RTC clock via NTP server and records the monotonic offset.

### 2.2 Camera Placement
- Stationary 1080p/4K 60 fps cameras positioned on tripods around the grazing enclosure (North, South, East, West angles).
- Unobstructed view of the head, jaws, and legs.
- Portable handheld camera tracking targeted sheep when moving across large pasture paddocks.

---

## 3. Session Recording Checklist

For every data collection session, the field team records in `metadata.json`:
- `sheep_id`: Unique identifier (e.g. `KUR_SHP_001`).
- `device_id`: Hardware collar serial (e.g. `ESP32_C3_001`).
- `session_id`: Structured code (e.g. `SESSION_20261119_01`).
- `collar_position`: Exact mounting orientation (ventral/lateral).
- `pasture_type`: Clover, rye grass, scrub pasture, or bare pen.
- `weather_conditions`: Ambient temperature, solar radiation, humidity, wind.
- `video_files`: File paths, start frame, and end frame.
- `observer_ids`: Names of primary and verifying annotators.

