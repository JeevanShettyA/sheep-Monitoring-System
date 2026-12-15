# Benchmark Scenarios: Sensor on Table & Lost Collar Detection

This directory contains controlled calibration scenarios specifically engineered to validate the detection of **Collar Detachment**, **Sensor Kept on Table**, and **Collar Lost in Paddock**.

---

### How the Detection Engine Works

Living animal resting vs an inanimate object resting on a table is distinguished by two biological signals:

```
+-------------------------------------------------------------------------------------------------------+
| SENSOR STATE               | DYNAMIC MOVEMENT (Acc + Gyro) | CONTACT TEMPERATURE (TMP117) | DETECTION |
+----------------------------+-------------------------------+------------------------------+-----------+
| 1. SENSOR ON TABLE         | Near zero (< 0.05 g)          | Ambient room (< 28.0°C)      | DETACHED  |
| 2. COLLAR LOST IN PADDOCK  | Shock spike -> zero (<0.05 g) | Ambient pasture (< 25.0°C)   | LOST      |
| 3. LIGHT MOVEMENT ON DESK  | Moderate (0.05 - 0.28 g)      | Ambient room (< 28.0°C)      | DESK_MOVE |
| 4. LIVING ANIMAL RESTING   | Micro-breathing (0.01 - 0.04g)| Sheep skin contact (34 - 39°C)| RESTING   |
+-------------------------------------------------------------------------------------------------------+
```

1. **Scenario 1: `scenario_1_sensor_on_table.csv`**
   - Acceleration stays motionless at $1.0g$ static gravity on $Z$.
   - Temperature reads room temperature ($22.4^\circ\text{C}$).
   - **System Output:** `SENSOR ON TABLE / COLLAR DETACHED`
   - **Alert:** `HIGH: Collar Detached / Kept on Table`

2. **Scenario 2: `scenario_2_sensor_lost_in_paddock.csv`**
   - High-energy running ($> 2.5g$, $38.1^\circ\text{C}$ body heat).
   - Second 20: Sharp impact spike ($12.5g$) as collar breaks or falls off.
   - Ground rest: Flatline motion and thermal cooling down to $19.8^\circ\text{C}$.
   - **System Output:** Transitions to `COLLAR_DETACHED_OR_LOST`.

3. **Scenario 3: `scenario_3_light_movements_on_table.csv`**
   - Sensor picked up and gently tilted on desk.
   - Temperature remains ambient ($23.2^\circ\text{C}$).
   - **System Output:** `LIGHT MOVEMENT ON TABLE / DESK`.

4. **Scenario 4: `scenario_4_genuine_animal_resting.csv`**
   - Zero whole-body locomotion, but living body contact temperature ($35.6^\circ\text{C}$) and cyclic respiratory micro-tremor ($0.4\text{ Hz}$ breathing cadence).
   - **System Output:** `ANIMAL_RESTING` (Normal, no alert).

5. **Scenario 5: `scenario_5_device_fallen_drop_event.csv`**
   - Starts in steady linear motion / steady walk ($a \approx 1.0g$, roll/pitch steady).
   - Sudden fall occurs:
     1. **Free-Fall Drop**: Microgravity weightlessness drop where $\|a\| < 0.25g$.
     2. **Deceleration Impact Spike**: Hard ground impact where $\|a\| = 4.35g$ and gyro jerk $\omega = 7.4\text{ rad/s}$.
     3. **Post-Impact Immobility**: Roll inversion to $83^\circ$, motion flatlines ($D < 0.01g$), contact temp cools down.
   - **System Output:** `DEVICE_FALLEN / SUDDEN DROP`
   - **Alert:** `CRITICAL: Sudden Device Fall / Drop Detected` (or `Acute Animal Collapse`)

---

### Testing Live from Terminal

Run the test feeder:
```bash
# 1. Test Sudden Fall & Floor Drop Event
python scripts/test_device_feeder.py --mode fall

# 2. Test Sensor on Table / Lost Collar
python scripts/test_device_feeder.py --mode table

# 3. Test Genuine Animal Resting (Body Heat)
python scripts/test_device_feeder.py --mode animal_resting

# 4. Test Simple and Light Movements on Desk
python scripts/test_device_feeder.py --mode light
```

