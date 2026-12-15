"""
Kuristra Precision Livestock Dataset: Schema Definitions
Formal schemas for raw sensor streams, session metadata, ground truth annotations, and windowed features.
"""

from typing import Dict, List, Optional
from dataclasses import dataclass
import json

ACTIVITY_CLASSES = [
    'WALKING',
    'RUNNING',
    'STANDING',
    'LYING',
    'GRAZING',
    'RUMINATING',
    'SCRATCHING',
    'UNKNOWN'
]

ACTIVITY_TO_ID = {name: idx for idx, name in enumerate(ACTIVITY_CLASSES)}
ID_TO_ACTIVITY = {idx: name for idx, name in enumerate(ACTIVITY_CLASSES)}

# Raw IMU Schema (CSV / Parquet)
IMU_SCHEMA_COLUMNS = [
    'timestamp_epoch_ms',    # Milliseconds since UTC epoch (monotonic reference)
    'elapsed_sec',           # Relative elapsed session time (seconds)
    'accel_x_ms2',           # X-axis acceleration in m/s^2 (range ±39.24 m/s^2 for ±4g)
    'accel_y_ms2',           # Y-axis acceleration in m/s^2
    'accel_z_ms2',           # Z-axis acceleration in m/s^2
    'gyro_x_rads',           # X-axis angular velocity in rad/s (range ±8.726 rad/s for ±500 deg/s)
    'gyro_y_rads',           # Y-axis angular velocity in rad/s
    'gyro_z_rads',           # Z-axis angular velocity in rad/s
    'sample_interval_ms',    # Time delta from preceding sample (nominal: 31.25 ms for 32 Hz)
]

# Raw TMP117 Temperature Schema
TEMPERATURE_SCHEMA_COLUMNS = [
    'timestamp_epoch_ms',
    'elapsed_sec',
    'temp_celsius',          # Contact temperature in °C (TMP117 resolution: 0.0078125 °C)
    'sensor_valid',          # Boolean I2C transmission integrity flag
]

# Raw Magnetometer Schema (AK09916)
MAGNETOMETER_SCHEMA_COLUMNS = [
    'timestamp_epoch_ms',
    'elapsed_sec',
    'mag_x_uT',              # X-axis microtesla (µT)
    'mag_y_uT',              # Y-axis microtesla (µT)
    'mag_z_uT',              # Z-axis microtesla (µT)
]

# Video Annotation Schema
ANNOTATION_SCHEMA_COLUMNS = [
    'sheep_id',
    'session_id',
    'activity',
    'start_timestamp_utc',
    'end_timestamp_utc',
    'start_elapsed_sec',
    'end_elapsed_sec',
    'duration_sec',
    'confidence',
    'observer_id',
    'video_reference',
    'video_start_frame',
    'video_end_frame',
    'notes'
]

# Metadata JSON Schema
@dataclass
class SessionMetadata:
    sheep_id: str
    device_id: str
    session_id: str
    recording_date_utc: str
    start_time_utc: str
    end_time_utc: str
    sampling_rate_hz: float
    collar_mounting_position: str
    sensor_orientation_desc: str
    pasture_condition: str
    ambient_temp_celsius: Optional[float]
    video_sync_offset_ms: float
    observers: List[str]
    notes: Optional[str] = None

    def to_json(self) -> str:
        return json.dumps(self.__dict__, indent=2)

