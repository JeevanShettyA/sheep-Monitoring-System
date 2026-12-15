#!/usr/bin/env python3
"""
Kuristra Precision Livestock Monitoring
Synthetic Benchmark Scenario Generator: "Collar on Table" & "Lost Collar Detection"

Generates controlled calibration datasets for:
  1. Sensor kept on table (zero dynamic movement, ambient room temperature ~22°C)
  2. Collar lost in paddock (sprint -> drop impact -> ground resting & cooling)
  3. Light movements on table (sensor picked up, gently nudged/tilted at ambient temp)
  4. Genuine animal resting (zero locomotion, but active body contact heat ~35°C & respiration)
"""

import os
import math
import random
import numpy as np
import pandas as pd

OUTPUT_DIR = "sheep_activity_dataset/benchmark_scenarios"
os.makedirs(OUTPUT_DIR, exist_ok=True)

SAMPLING_RATE_HZ = 32
DURATION_SEC = 60
TOTAL_SAMPLES = SAMPLING_RATE_HZ * DURATION_SEC

def generate_table_resting_scenario() -> pd.DataFrame:
    """Scenario 1: Sensor sitting completely flat and still on a wooden desk/table."""
    timestamps = [f"2026-11-19T08:00:{i//32:02d}.{int((i%32)*31.25):03d}Z" for i in range(TOTAL_SAMPLES)]
    
    # Static gravity aligned with Z axis, sensor noise only (sigma ~ 0.003g)
    ax = np.random.normal(0.002, 0.002, TOTAL_SAMPLES)
    ay = np.random.normal(-0.001, 0.002, TOTAL_SAMPLES)
    az = np.random.normal(0.999, 0.002, TOTAL_SAMPLES) # 1.0g static gravity
    
    # Gyro noise only (rad/s)
    gx = np.random.normal(0.000, 0.001, TOTAL_SAMPLES)
    gy = np.random.normal(0.000, 0.001, TOTAL_SAMPLES)
    gz = np.random.normal(0.000, 0.001, TOTAL_SAMPLES)
    
    # Ambient room temperature: 22.4°C (Cold compared to living sheep body 38°C)
    temp = np.random.normal(22.4, 0.05, TOTAL_SAMPLES)
    
    df = pd.DataFrame({
        "timestamp_utc": timestamps,
        "sample_index": range(TOTAL_SAMPLES),
        "accel_x_g": np.round(ax, 4),
        "accel_y_g": np.round(ay, 4),
        "accel_z_g": np.round(az, 4),
        "gyro_x_rads": np.round(gx, 4),
        "gyro_y_rads": np.round(gy, 4),
        "gyro_z_rads": np.round(gz, 4),
        "temperature_c": np.round(temp, 2),
        "ground_truth_state": "SENSOR_ON_TABLE",
        "expected_detection": "COLLAR_DETACHED_OR_LOST",
        "collar_attached_to_animal": False,
        "alert_triggered": True
    })
    return df

def generate_lost_in_paddock_scenario() -> pd.DataFrame:
    """Scenario 2: Sheep running -> collar snags/drops to grass -> cooling down to ambient ground temp."""
    timestamps = [f"2026-11-19T08:15:{i//32:02d}.{int((i%32)*31.25):03d}Z" for i in range(TOTAL_SAMPLES)]
    
    ax = np.zeros(TOTAL_SAMPLES)
    ay = np.zeros(TOTAL_SAMPLES)
    az = np.zeros(TOTAL_SAMPLES)
    gx = np.zeros(TOTAL_SAMPLES)
    gy = np.zeros(TOTAL_SAMPLES)
    gz = np.zeros(TOTAL_SAMPLES)
    temp = np.zeros(TOTAL_SAMPLES)
    labels = []
    
    # Phase 1 (0 to 20 seconds): Active sheep running
    run_samples = 20 * SAMPLING_RATE_HZ
    t_run = np.linspace(0, 20, run_samples)
    gait = np.sin(2 * np.pi * 2.8 * t_run)
    ax[:run_samples] = gait * 0.8 + np.random.normal(0, 0.1, run_samples)
    ay[:run_samples] = np.cos(2 * np.pi * 2.8 * t_run) * 1.2 + np.random.normal(0, 0.1, run_samples)
    az[:run_samples] = 1.0 + gait * 1.5 + np.random.normal(0, 0.1, run_samples)
    gx[:run_samples] = gait * 2.5 + np.random.normal(0, 0.1, run_samples)
    temp[:run_samples] = 37.8 + np.random.normal(0, 0.05, run_samples) # Animal body heat
    labels.extend(["RUNNING_ON_SHEEP"] * run_samples)
    
    # Phase 2 (Second 20): Ground impact drop spike
    impact_idx = run_samples
    ax[impact_idx] = -4.8
    ay[impact_idx] = 6.2
    az[impact_idx] = 12.5 # Impact spike
    gx[impact_idx] = 8.4
    temp[impact_idx] = 37.7
    labels.append("COLLAR_DROP_IMPACT")
    
    # Phase 3 (21 to 60 seconds): Resting on pasture ground, cooling down
    rest_samples = TOTAL_SAMPLES - (run_samples + 1)
    ax[impact_idx+1:] = np.random.normal(0.25, 0.003, rest_samples) # Resting at slight ground slope
    ay[impact_idx+1:] = np.random.normal(-0.15, 0.003, rest_samples)
    az[impact_idx+1:] = np.random.normal(0.95, 0.003, rest_samples)
    gx[impact_idx+1:] = np.random.normal(0.000, 0.001, rest_samples)
    
    # Cooling curve from 37.7°C down to 19.5°C
    decay = np.exp(-np.linspace(0, 2.5, rest_samples))
    temp[impact_idx+1:] = 19.5 + (37.7 - 19.5) * decay + np.random.normal(0, 0.04, rest_samples)
    labels.extend(["LOST_IN_PADDOCK"] * rest_samples)
    
    df = pd.DataFrame({
        "timestamp_utc": timestamps,
        "sample_index": range(TOTAL_SAMPLES),
        "accel_x_g": np.round(ax, 4),
        "accel_y_g": np.round(ay, 4),
        "accel_z_g": np.round(az, 4),
        "gyro_x_rads": np.round(gx, 4),
        "gyro_y_rads": np.round(gy, 4),
        "gyro_z_rads": np.round(gz, 4),
        "temperature_c": np.round(temp, 2),
        "ground_truth_state": labels,
        "collar_attached_to_animal": [i < run_samples for i in range(TOTAL_SAMPLES)],
        "alert_triggered": [i >= run_samples for i in range(TOTAL_SAMPLES)]
    })
    return df

def generate_light_table_movement_scenario() -> pd.DataFrame:
    """Scenario 3: Sensor handled on desk (light tilts, gentle nudges at ambient temp ~22°C)."""
    timestamps = [f"2026-11-19T08:30:{i//32:02d}.{int((i%32)*31.25):03d}Z" for i in range(TOTAL_SAMPLES)]
    t = np.linspace(0, 60, TOTAL_SAMPLES)
    
    # Gentle handling sinusoidal tilt
    tilt = np.sin(2 * np.pi * 0.2 * t) * 0.15
    ax = tilt + np.random.normal(0, 0.015, TOTAL_SAMPLES)
    ay = np.cos(2 * np.pi * 0.2 * t) * 0.12 + np.random.normal(0, 0.015, TOTAL_SAMPLES)
    az = 0.98 + np.random.normal(0, 0.02, TOTAL_SAMPLES)
    gx = np.sin(2 * np.pi * 0.2 * t) * 0.18 + np.random.normal(0, 0.01, TOTAL_SAMPLES)
    gy = np.cos(2 * np.pi * 0.2 * t) * 0.14 + np.random.normal(0, 0.01, TOTAL_SAMPLES)
    gz = np.random.normal(0, 0.02, TOTAL_SAMPLES)
    temp = np.random.normal(23.2, 0.05, TOTAL_SAMPLES)
    
    df = pd.DataFrame({
        "timestamp_utc": timestamps,
        "sample_index": range(TOTAL_SAMPLES),
        "accel_x_g": np.round(ax, 4),
        "accel_y_g": np.round(ay, 4),
        "accel_z_g": np.round(az, 4),
        "gyro_x_rads": np.round(gx, 4),
        "gyro_y_rads": np.round(gy, 4),
        "gyro_z_rads": np.round(gz, 4),
        "temperature_c": np.round(temp, 2),
        "ground_truth_state": "LIGHT_MOVEMENT_ON_TABLE",
        "expected_detection": "LIGHT_MOVEMENT_AMBIENT",
        "collar_attached_to_animal": False,
        "alert_triggered": False
    })
    return df

def generate_genuine_animal_resting_scenario() -> pd.DataFrame:
    """Scenario 4: Genuine living sheep resting in pasture (body heat ~35.5°C + respiration micro-tremor)."""
    timestamps = [f"2026-11-19T08:45:{i//32:02d}.{int((i%32)*31.25):03d}Z" for i in range(TOTAL_SAMPLES)]
    t = np.linspace(0, 60, TOTAL_SAMPLES)
    
    # Quadruped respiration rate (~24 breaths/min = 0.4 Hz, micro-acceleration 0.015g)
    breath = np.sin(2 * np.pi * 0.4 * t) * 0.015
    ax = np.random.normal(0.01, 0.005, TOTAL_SAMPLES)
    ay = np.random.normal(-0.02, 0.005, TOTAL_SAMPLES)
    az = 0.99 + breath + np.random.normal(0, 0.005, TOTAL_SAMPLES)
    gx = np.random.normal(0, 0.004, TOTAL_SAMPLES)
    gy = np.random.normal(0, 0.004, TOTAL_SAMPLES)
    gz = np.random.normal(0, 0.004, TOTAL_SAMPLES)
    temp = np.random.normal(35.6, 0.08, TOTAL_SAMPLES) # Contact body heat
    
    df = pd.DataFrame({
        "timestamp_utc": timestamps,
        "sample_index": range(TOTAL_SAMPLES),
        "accel_x_g": np.round(ax, 4),
        "accel_y_g": np.round(ay, 4),
        "accel_z_g": np.round(az, 4),
        "gyro_x_rads": np.round(gx, 4),
        "gyro_y_rads": np.round(gy, 4),
        "gyro_z_rads": np.round(gz, 4),
        "temperature_c": np.round(temp, 2),
        "ground_truth_state": "ANIMAL_RESTING",
        "expected_detection": "RESTING_WORN_ON_SHEEP",
        "collar_attached_to_animal": True,
        "alert_triggered": False
    })
    return df

def main():
    print("\n" + "=" * 65)
    print("  KURISTRA SYNTHETIC BENCHMARK SCENARIO GENERATOR")
    print("  Generating 'Sensor on Table' & 'Lost Collar' Scenarios...")
    print("=" * 65)
    
    scenarios = {
        "scenario_1_sensor_on_table.csv": generate_table_resting_scenario(),
        "scenario_2_sensor_lost_in_paddock.csv": generate_lost_in_paddock_scenario(),
        "scenario_3_light_movements_on_table.csv": generate_light_table_movement_scenario(),
        "scenario_4_genuine_animal_resting.csv": generate_genuine_animal_resting_scenario()
    }
    
    for filename, df in scenarios.items():
        path = os.path.join(OUTPUT_DIR, filename)
        df.to_csv(path, index=False)
        print(f"[Generated] {filename:38s} | {len(df)} samples ({DURATION_SEC}s @ {SAMPLING_RATE_HZ}Hz) -> {path}")
        
    print(f"\n[Success] All benchmark scenarios saved to: {OUTPUT_DIR}/\n")

if __name__ == "__main__":
    main()

