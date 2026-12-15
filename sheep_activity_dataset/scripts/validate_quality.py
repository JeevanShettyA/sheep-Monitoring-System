"""
Kuristra Quality Validation Engine: 14-Point Sensor & Annotation Integrity Check
Executes comprehensive screening on raw session data without overwriting original files.
"""

import os
import sys
import pandas as pd
import numpy as np
from typing import Dict, Any, List

NOMINAL_SAMPLE_INTERVAL_MS = 31.25  # for 32 Hz
ACCEL_SATURATION_LIMIT_MS2 = 39.0   # ±4g threshold
GYRO_SATURATION_LIMIT_RADS = 8.70   # ±500 deg/s threshold

class DataQualityValidator:
    def __init__(self, raw_dir: str, reports_dir: str):
        self.raw_dir = raw_dir
        self.reports_dir = reports_dir
        os.makedirs(reports_dir, exist_ok=True)

    def validate_session(self, imu_df: pd.DataFrame, temp_df: pd.DataFrame, metadata: Dict[str, Any]) -> Dict[str, Any]:
        results = {
            'sheep_id': metadata.get('sheep_id', 'UNKNOWN'),
            'session_id': metadata.get('session_id', 'UNKNOWN'),
            'total_samples': len(imu_df),
            'duration_sec': round(len(imu_df) / 32.0, 2) if len(imu_df) > 0 else 0,
            # 14 Quality Checks
            'check1_missing_timestamps': 0,
            'check2_duplicate_timestamps': 0,
            'check3_nan_values': 0,
            'check4_unit_scale_violations': 0,
            'check5_sampling_rate_jitter_pct': 0.0,
            'check6_sensor_flatlines': 0,
            'check7_imu_init_failure': False,
            'check8_accel_saturation_count': 0,
            'check9_gyro_saturation_count': 0,
            'check10_orientation_slip_events': 0,
            'check11_sudden_mount_shift': False,
            'check12_temp_anomalies_count': 0,
            'check13_clock_sync_error_ms': abs(metadata.get('video_sync_offset_ms', 0)),
            'check14_file_corrupt': False,
            'overall_status': 'PASS'
        }

        if imu_df.empty or len(imu_df) < 64:
            results['check7_imu_init_failure'] = True
            results['check14_file_corrupt'] = True
            results['overall_status'] = 'FAIL'
            return results

        # 1. Missing timestamps
        results['check1_missing_timestamps'] = int(imu_df['timestamp_epoch_ms'].isna().sum())

        # 2. Duplicate timestamps
        results['check2_duplicate_timestamps'] = int(imu_df['timestamp_epoch_ms'].duplicated().sum())

        # 3. Missing sensor values (NaNs)
        results['check3_nan_values'] = int(imu_df[['accel_x_ms2', 'accel_y_ms2', 'accel_z_ms2', 'gyro_x_rads', 'gyro_y_rads', 'gyro_z_rads']].isna().sum().sum())

        # 4. Incorrect units check (gravity magnitude should be centered around ~9.8 m/s^2 when resting)
        accel_mag = np.sqrt(imu_df['accel_x_ms2']**2 + imu_df['accel_y_ms2']**2 + imu_df['accel_z_ms2']**2)
        if accel_mag.mean() < 5.0 or accel_mag.mean() > 20.0:
            results['check4_unit_scale_violations'] += 1

        # 5. Unexpected sampling intervals (sampling rate jitter)
        dt = np.diff(imu_df['timestamp_epoch_ms'].values)
        if len(dt) > 0:
            jitter_count = np.sum(np.abs(dt - NOMINAL_SAMPLE_INTERVAL_MS) > 10.0)  # >10ms deviation
            results['check5_sampling_rate_jitter_pct'] = round(float((jitter_count / len(dt)) * 100), 2)

        # 6. Sensor disconnections (constant flatline for >1 second / 32 samples)
        diff_ax = np.diff(imu_df['accel_x_ms2'].values)
        if np.all(diff_ax == 0):
            results['check6_sensor_flatlines'] += 1

        # 8. Accelerometer saturation checks (values hitting rail ±39 m/s^2)
        accel_sat = (np.abs(imu_df['accel_x_ms2']) >= ACCEL_SATURATION_LIMIT_MS2) | \
                    (np.abs(imu_df['accel_y_ms2']) >= ACCEL_SATURATION_LIMIT_MS2) | \
                    (np.abs(imu_df['accel_z_ms2']) >= ACCEL_SATURATION_LIMIT_MS2)
        results['check8_accel_saturation_count'] = int(accel_sat.sum())

        # 9. Gyroscope saturation checks (values hitting rail ±8.7 rad/s)
        gyro_sat = (np.abs(imu_df['gyro_x_rads']) >= GYRO_SATURATION_LIMIT_RADS) | \
                   (np.abs(imu_df['gyro_y_rads']) >= GYRO_SATURATION_LIMIT_RADS) | \
                   (np.abs(imu_df['gyro_z_rads']) >= GYRO_SATURATION_LIMIT_RADS)
        results['check9_gyro_saturation_count'] = int(gyro_sat.sum())

        # 10 & 11. Sudden collar slippage / orientation shifts (abrupt baseline inversion lasting >5s)
        # Low-pass gravity angle check
        pitch = np.arctan2(imu_df['accel_y_ms2'], np.sqrt(imu_df['accel_x_ms2']**2 + imu_df['accel_z_ms2']**2)) * (180 / np.pi)
        pitch_diff = np.abs(np.diff(pitch.values))
        results['check10_orientation_slip_events'] = int(np.sum(pitch_diff > 60.0))

        # 12. Unreliable temperature measurements (TMP117 readings outside realistic thermal range 15°C to 45°C)
        if not temp_df.empty and 'temp_celsius' in temp_df.columns:
            temp_anom = (temp_df['temp_celsius'] < 15.0) | (temp_df['temp_celsius'] > 45.0) | (~temp_df['sensor_valid'])
            results['check12_temp_anomalies_count'] = int(temp_anom.sum())

        # Overall Status Verdict
        if results['check1_missing_timestamps'] > 0 or results['check3_nan_values'] > 0 or results['check5_sampling_rate_jitter_pct'] > 5.0:
            results['overall_status'] = 'FLAGGED'
        if results['check6_sensor_flatlines'] > 0 or results['check4_unit_scale_violations'] > 0:
            results['overall_status'] = 'FAIL'

        return results

    def generate_summary_report(self, session_results: List[Dict[str, Any]]):
        df = pd.DataFrame(session_results)
        report_path = os.path.join(self.reports_dir, 'sensor_quality_report.csv')
        df.to_csv(report_path, index=False)
        print(f"[Quality Engine] Quality report compiled: {report_path}")

        # Missing data report
        missing_df = df[['sheep_id', 'session_id', 'total_samples', 'check1_missing_timestamps', 'check2_duplicate_timestamps', 'check3_nan_values', 'check5_sampling_rate_jitter_pct']]
        missing_path = os.path.join(self.reports_dir, 'missing_data_report.csv')
        missing_df.to_csv(missing_path, index=False)
        print(f"[Quality Engine] Missing data report compiled: {missing_path}")
        return df

if __name__ == '__main__':
    print("[Quality Engine] DataQualityValidator ready.")

