# Research-Grade Sheep Activity Dataset (ICM-20948)
## Dataset Technical Specification & Architecture

### 1. Overview
This dataset specification describes an open, reproducible, peer-reviewed precision livestock research protocol for sheep activity recognition using a collar-mounted **InvenSense ICM-20948 9-axis Inertial Measurement Unit (IMU)**, a **Texas Instruments TMP117 high-precision contact temperature sensor**, and a **Seeed Studio XIAO ESP32-C3 microcontroller** edge gateway node.

- **Target Species:** Ovis aries (Pastoral domestic sheep)
- **Target Herd Size:** Initial 5-sheep pilot trial expanding to 20–30 sheep for the complete cross-animal cohort.
- **Recording Modality:** Continuous kinematic multi-axis time series synchronized with dual-angle 1080p 60 fps digital video ground-truth.
- **Core Scientific Purpose:** To evaluate which naturally occurring sheep behaviours can be reliably detected and classified using a neck-mounted 9-axis IMU, which require additional modalities, and which cannot be reliably separated by collar kinematics alone.

---

### 2. Multi-Dimensional Hierarchical Annotation Framework
Traditional animal activity datasets force mutually exclusive single labels onto complex behavioural states. A sheep can be simultaneously **STANDING** while **GRAZING**, or **LYING** while **RUMINATING**, or **STANDING** in an **ALERT** posture.

This dataset disassociates bodily orientation from behavioural action across three concurrent dimensions:

$$\text{Annotation}(t) = \Big\langle \text{Posture}(t), \quad \text{Primary Behaviour}(t), \quad \big\{ \text{Secondary Events}(t) \big\} \Big\rangle$$

```
+----------------------------------------------------------------------------------------------------+
|                                HIERARCHICAL ANNOTATION ARCHITECTURE                               |
+------------------------------------+----------------------------------+----------------------------+
| 1. POSTURE (Kinematic State)       | 2. PRIMARY BEHAVIOUR             | 3. SECONDARY EVENTS        |
+------------------------------------+----------------------------------+----------------------------+
| • STANDING                         | • WALKING                        | • HEAD_SHAKING             |
| • LYING                            | • RUNNING                        | • EAR_FLICKING             |
| • MOVING                           | • GRAZING                        | • JUMPING                  |
| • TRANSITION (e.g. Lie-to-Stand)   | • RUMINATING                     | • RUBBING                  |
| • UNKNOWN / OBSCURED               | • TROUGH_FEEDING                 | • HEAD_BUTTING             |
|                                    | • DRINKING                       | • SUCKLING                 |
|                                    | • SCRATCHING                     | • URINATION                |
|                                    | • GROOMING                       | • DEFECATION               |
|                                    | • SOCIAL_INTERACTION             | • STARTLE_RESPONSE         |
|                                    | • ALERT                          | • VOCALISATION_MOVEMENT    |
|                                    | • RESTING                        |                            |
|                                    | • OTHER                          |                            |
|                                    | • UNKNOWN                        |                            |
+------------------------------------+----------------------------------+----------------------------+
```

---

### 3. Coordinate System & Axis Conventions

The ICM-20948 coordinate frame is defined relative to the sheep's cervical anatomy:

- **+Y Axis (Cranial):** Points forward along the longitudinal axis of the neck toward the sheep's snout/mandible.
- **-Y Axis (Caudal):** Points backward toward the chest, shoulders, and spine.
- **+X Axis (Sinistral / Lateral Left):** Points outward to the left side of the sheep's neck.
- **-X Axis (Dextral / Lateral Right):** Points outward to the right side of the sheep's neck.
- **+Z Axis (Normal / Outward Ventral):** Points perpendicularly away from the neck surface outwards into ambient air.
- **-Z Axis (Inward Ventral):** Points directly towards the sheep's ventral cervical skin surface.

$$\text{Pitch } (\theta) = \arctan2\left(-a_x, \sqrt{a_y^2 + a_z^2}\right) \times \frac{180^\circ}{\pi}$$
$$\text{Roll } (\phi) = \arctan2\left(a_y, a_z\right) \times \frac{180^\circ}{\pi}$$

---

### 4. Experimental Hardware Configuration
1. **ICM-20948 (9-DOF MotionTracking Device):**
   - 3-axis Accelerometer ($\pm 4.0\text{ g}$, $8192\text{ LSB/g}$, $11.5\text{ Hz}$ DLPF bandwidth)
   - 3-axis Gyroscope ($\pm 500^\circ\text{/s}$, $65.5\text{ LSB/}^\circ\text{/s}$, $12.1\text{ Hz}$ DLPF bandwidth)
   - 3-axis AK09916 Magnetometer ($\pm 4900\text{ }\mu\text{T}$, $0.15\text{ }\mu\text{T/LSB}$, $10\text{ Hz}$ sampling rate)
2. **TMP117 Temperature Sensor:**
   - Operational range $-55^\circ\text{C}$ to $+150^\circ\text{C}$ ($\pm 0.10^\circ\text{C}$ accuracy)
   - Read at $1.0\text{ Hz}$. Stored separately from movement kinematics. Never treated as veterinary core body temperature.
3. **Seeed Studio XIAO ESP32-C3:**
   - 32-bit RISC-V single-core processor @ 160 MHz.
   - Internal monotonic hardware timer ($1\text{ }\mu\text{s}$ resolution).
   - Onboard flash ring-buffering for offline telemetry storage during network dead-zones.
4. **Raspberry Pi 5 Gateway & Data Management System:**
   - Quad-core ARM Cortex-A76 @ 2.4 GHz, 8 GB LPDDR4X RAM.
   - Host for Mosquitto MQTT broker, Parquet time-series data warehouse, and offline signal validation scripts.
