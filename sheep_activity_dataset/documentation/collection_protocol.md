# Experimental Data Collection Protocol
## Wearable Collar Deployment & Multi-Camera Video Ground-Truth Synchronisation

### 1. Ethical Governance & Animal Welfare Safeguards
- **Institutional Ethics:** All data collection protocols comply with the International Society for Applied Ethology (ISAE) guidelines and institutional animal ethics committees for agricultural research.
- **Maximum Collar Payload:** The total mass of the collar, IP67 waterproof enclosure, ESP32-C3 node, ICM-20948 IMU, TMP117 sensor, and 1200 mAh LiPo battery is **$142\text{ g}$**. For adult ewes weighing $45\text{--}75\text{ kg}$, this constitutes $\approx 0.19\text{--}0.31\%$ of total body mass, strictly adhering to the $< 2.0\%$ wildlife and livestock bio-logging limit.
- **Break-Away Mechanism:** Collars incorporate a calibrated commercial break-away elastic insert engineered to release under tensile loads exceeding $110\text{ N}$, preventing animal asphyxiation if snagged on paddock fencing or brush.
- **48-Hour Habituation:** Dummy collars matching the exact mass and dimensions of active units are fitted to all subjects 48 hours before active logging. This eliminates transient tactile discomfort, abnormal neck rubbing, and behavioral bias caused by unfamiliar collar contact.
- **Veterinary Monitoring:** Daily neck skin examinations are conducted before and after logging sessions to confirm zero chafing, moisture retention, or wool loss.

---

### 2. Experimental Cohort Progression
1. **Phase 1 Pilot Study ($n = 5$ sheep):**
   - Goal: Validate sampling stability, clock synchronisation, collar tightness stability, and preliminary inter-rater annotation agreement.
   - Cohort: 5 mature dry ewes observed over 3 consecutive days in a controlled pasture paddock.
2. **Phase 2 Scaled Multi-Animal Trial ($n = 20\text{--}30$ sheep):**
   - Goal: Capture inter-animal phenotypic variability, distinct breed cadences, age groups, and environmental weather conditions.
   - Cohort: 25 sheep recorded in rotating groups across diurnal pasture, night pen resting, and transition intervals.

---

### 3. Collar Mounting & Orientation Locking Protocol
1. **Anatomical Positioning:**
   The collar must be positioned high on the ventral cervical region, immediately caudal to the mandibular angle (throat-latch area).
2. **The Two-Finger Fit Rule:**
   - Two fingers ($2.5\text{--}3.0\text{ cm}$) must slide smoothly between the sheep's ventral neck tissue and the inner collar band.
   - *Too Loose:* Induces azimuthal rotation around the neck, causing the $+Z$-axis to migrate laterally, corrupting pitch/roll posture estimations and attenuating masticatory chewing vibrations.
   - *Too Tight:* Restricts esophageal peristalsis during cud regurgitation, causing distress and altering rumination cadence.
3. **Axis Locking Verification:**
   - $+Y$-axis must align pointing cranial (toward snout).
   - $+Z$-axis must point outward away from the throat latch.
   - An index mark is aligned with the ventral midline of the neck.

---

### 4. Dual-Camera Video Synchronization Protocol

```
                     PASTURE EXPERIMENTAL OBSERVATION ZONE
+-----------------------------------------------------------------------------+
|                                                                             |
|      [Camera A: 1080p 60fps] (Profile / Broadside View of Flank)            |
|                   \                                                         |
|                    \                                                        |
|                     v                                                       |
|                  [ Sheep ] <---- Fitted with Collar & ICM-20948             |
|                     ^                                                       |
|                    /                                                        |
|                   /                                                         |
|      [Camera B: 1080p 60fps] (Frontal / Oblique Overhead View of Snout)     |
|                                                                             |
+-----------------------------------------------------------------------------+
```

1. **Clock Synchronisation:**
   The central Raspberry Pi 5 gateway and recording workstations run local Network Time Protocol (NTP) synchronized to UTC (millisecond precision).
2. **Physical Kinetic Impulse Synchronisation Spike:**
   - At session initiation ($T_0$) and termination ($T_{end}$), an operator visibly taps the collar enclosure against a rigid wooden calibration post in full unobstructed view of both Camera A and Camera B.
   - This induces an abrupt kinetic impulse spike:
     $$|\mathbf{a}(t)| > 4.5g \quad \text{within } \Delta t < 25\text{ ms}$$
   - In post-processing, the exact video frame where physical contact occurs is aligned with the acceleration impulse peak sample in the IMU data stream, achieving sub-$35\text{ ms}$ temporal ground-truth synchronisation.

---

### 5. Recording Session Checklist & Protocol Steps

```
PRE-SESSION:
[ ] Verify LiPo cell voltage >= 4.10 V using digital multimeter.
[ ] Flash Seeed XIAO ESP32-C3 with verified production firmware (v1.2.0).
[ ] Run 60-second static IMU sensor calibration on level flat surface.
[ ] Check SD / flash buffer health and verify zero corrupted sectors.
[ ] Synchronise gateway system clock via NTP (UTC).
[ ] Confirm optical clarity and battery state of Camera A and Camera B.

MOUNTING & COLLAR FITTING:
[ ] Bring sheep into handling race using low-stress handling methods.
[ ] Part wool along ventral cervical line to ensure TMP117 skin contact.
[ ] Fasten collar ensuring the Two-Finger Fit Rule is satisfied.
[ ] Verify +Y axis points cranial and +Z axis points outward.
[ ] Record Animal ID, Collar Hardware ID, and Session ID in ledger.

ACTIVE SESSION RECORDING:
[ ] Execute T0 physical impulse sync tap in direct camera view; note video timecode.
[ ] Release sheep into observation paddock.
[ ] Maintain continuous video tracking with both cameras.
[ ] Observers take timestamped field notes for any atypical environmental disturbance.
[ ] Log MQTT telemetry packets continuously to unbuffered Parquet archive.

POST-SESSION TEARDOWN:
[ ] Bring sheep back into race.
[ ] Execute Tend termination impulse sync tap in camera view.
[ ] Carefully unbuckle collar and inspect sheep's neck tissue.
[ ] Offload video files (`.mp4`) and verify no dropped frames.
[ ] Run automated 14-point data quality script (`validate_quality.py`).
```

---

### 6. Natural Observation Durations (Targets per Animal)
To prevent artificial behavioural distortion, sheep are **never** forced to perform activities. Rare events are gathered through extended continuous natural observation across morning, midday, and dusk:

| Target Activity | Pilot Target (per sheep) | Scaled Target (Cohort Total) | Natural Observation Strategy |
|---|---|---|---|
| **Grazing** | $90\text{ minutes}$ | $45.0\text{ hours}$ | Morning ($07:00\text{--}10:00$) & late afternoon ($16:00\text{--}19:00$) |
| **Lying** | $60\text{ minutes}$ | $30.0\text{ hours}$ | Midday heat resting ($12:00\text{--}15:00$) & evening |
| **Rumination** | $60\text{ minutes}$ | $30.0\text{ hours}$ | Resting periods $1\text{--}3\text{ hours}$ following heavy grazing |
| **Standing** | $60\text{ minutes}$ | $30.0\text{ hours}$ | Intermittent resting, scanning, and social pauses |
| **Walking** | $60\text{ minutes}$ | $30.0\text{ hours}$ | Paddock transit, moving between grazing patches |
| **Running** | $20\text{ minutes}$ | $10.0\text{ hours}$ | Naturally occurring gambolling, herding responses |
| **Trough Feeding**| $30\text{ minutes}$ | $15.0\text{ hours}$ | Scheduled morning supplement ration delivery |
| **Drinking** | $15\text{ minutes}$ | $7.5\text{ hours}$ | Natural water trough visitations |
| **Scratching / Grooming** | Event-based | $\ge 250\text{ events}$ | Opportunistic capture during long-duration resting |
| **Head Shaking** | Event-based | $\ge 300\text{ events}$ | Opportunistic capture (insect irritation, ear shakes) |

