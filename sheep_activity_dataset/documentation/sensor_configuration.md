# Sensor Configuration & Hardware Experiments
## ICM-20948, TMP117, 32Hz vs 16Hz & 6-Axis vs 9-Axis Evaluations

### 1. ICM-20948 Register Configuration & Physical Limits

| Parameter | Accelerometer | Gyroscope | Magnetometer (AK09916) |
|---|---|---|---|
| **Configured Full Scale** | $\pm 4.0\text{ g}$ ($\pm 39.24\text{ m/s}^2$) | $\pm 500^\circ\text{/s}$ ($\pm 8.727\text{ rad/s}$) | $\pm 4900\text{ }\mu\text{T}$ |
| **Sensitivity Factor** | $8192\text{ LSB/g}$ ($835.4\text{ LSB/(m/s}^2)$) | $65.5\text{ LSB/}^\circ\text{/s}$ ($3753\text{ LSB/(rad/s)}$)| $0.15\text{ }\mu\text{T/LSB}$ |
| **Digital Low-Pass Filter (DLPF)** | Config 3 ($11.5\text{ Hz}$ bandwidth) | Config 3 ($12.1\text{ Hz}$ bandwidth) | Internal decimation filter |
| **Noise Density** | $230\text{ }\mu\text{g/}\sqrt{\text{Hz}}$ | $0.015^\circ\text{/s/}\sqrt{\text{Hz}}$ | $0.6\text{ }\mu\text{T RMS}$ |
| **Sampling Rate ($f_s$)** | $32.0\text{ Hz}$ (Sample period $\Delta t = 31.25\text{ ms}$) | $32.0\text{ Hz}$ ($\Delta t = 31.25\text{ ms}$) | $10.0\text{ Hz}$ (Internal ODR) |
| **Physical Output Units** | $\text{m/s}^2$ | $\text{rad/s}$ | $\mu\text{T}$ (Microteslas) |

---

### 2. Contact Temperature (TMP117) Configuration
- **Sampling Frequency:** $1.0\text{ Hz}$ ($\Delta t = 1000\text{ ms}$).
- **Digital Resolution:** 16-bit ($0.0078125^\circ\text{C}$ per LSB).
- **Physical Accuracy:** NIST-traceable $\pm 0.10^\circ\text{C}$ from $-20^\circ\text{C}$ to $+50^\circ\text{C}$.
- **Physiological Isolation Rule:** Contact temperature reflects external ventral neck skin and wool boundary dynamics, heavily influenced by ambient solar radiation and wind chill. **It must be archived in a separate time series (`temperature.csv`) and excluded from primary movement classification feature matrices.**

---

### 3. Sampling Frequency Comparison Plan: 32 Hz vs 16 Hz

#### Scientific Rationale:
- **Biomechanical Nyquist Limits:**
  - Sheep quadrupedal locomotion gait frequency: $1.2\text{--}2.2\text{ Hz}$ (requires $f_s \ge 4.4\text{ Hz}$).
  - Grazing head sweeps and bites: $1.5\text{--}3.5\text{ Hz}$ (requires $f_s \ge 7.0\text{ Hz}$).
  - Rumination mastication vibrations: $0.8\text{--}1.2\text{ Hz}$ fundamental, with muscular jaw tremors reaching $5.0\text{--}12.0\text{ Hz}$ (requires $f_s \ge 24\text{ Hz}$).
- **The Experiment:**
  1. Record primary dataset at raw $32.0\text{ Hz}$.
  2. Synthesise an exact downsampled $16.0\text{ Hz}$ variant by applying an 8th-order Chebyshev anti-aliasing decimation filter (`scipy.signal.decimate`).
  3. Extract identical feature sets across both versions and benchmark classification accuracy (Macro F1) against battery draw and storage volume.

| Evaluation Metric | Raw 32 Hz Configuration | Downsampled 16 Hz Configuration | Research Hypothesis |
|---|---|---|---|
| **ESP32 Power Draw** | $\approx 25.5\text{ mA}$ average | $\approx 18.2\text{ mA}$ average | $28\%$ battery life extension at 16 Hz |
| **Storage per Day** | $12.4\text{ MB}$ raw per sheep | $6.2\text{ MB}$ raw per sheep | $50\%$ storage savings |
| **Locomotion F1 (Walk/Run)** | Expected $\ge 0.94$ | Expected $\ge 0.93$ | Negligible change ($< 1\%$ loss) |
| **Rumination F1** | Expected $\ge 0.88$ | Expected $\le 0.81$ | **Significant degradation ($> 7\%$ loss)** due to attenuation of high-frequency jaw tremor harmonics |

---

### 4. Six-Axis (Acc + Gyro) versus Nine-Axis (Acc + Gyro + Mag) Experiment

#### Scientific Problem:
While magnetometers provide an absolute compass yaw reference ($\psi$), agricultural pastoral environments contain substantial magnetic disturbances:
- Galvanised steel stock fences, wire netting, and steel gates.
- Steel water troughs and automated grain feed hoppers.
- Corrugated iron shearing sheds and holding yards.

```
                          MAGNETOMETER DISTURBANCE STUDY
+-----------------------------------------------------------------------------------+
| CASE A: OPEN PASTURE                                                              |
| Earth's magnetic field vector B_earth is homogeneous: ||B|| ~ 42 µT.               |
| Magnetometer provides stable heading reference for directional flock movement.    |
+-----------------------------------------------------------------------------------+
                                         vs
+-----------------------------------------------------------------------------------+
| CASE B: NEAR METAL WATER TROUGH / CORRUGATED BARN                                 |
| Local hard-iron and soft-iron distortions cause catastrophic heading errors.       |
| Measured field ||B|| spikes to 85 µT or drops to 12 µT.                           |
| Spurious rotational features can cause classifier to mistake drinking for head shaking.|
+-----------------------------------------------------------------------------------+
```

#### Experimental Protocol:
1. **Configuration 1 (Acc Only):** 3-axis accelerometer baseline ($42\text{ features}$).
2. **Configuration 2 (Acc + Gyro - 6-DOF):** Accelerometer + Gyroscope ($78\text{ features}$). Primary recommended baseline.
3. **Configuration 3 (Full 9-Axis):** Accelerometer + Gyroscope + Magnetometer ($102\text{ features}$).
4. **Validation Test:** Evaluate whether Configuration 3 yields statistically significant Macro F1 gains ($p < 0.05$ via McNemar's test) over Configuration 2, or whether ferromagnetic proximity degrades classification around feeding troughs.

