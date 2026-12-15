# Raw Ingested Sensor Data Archive

Organised strictly per animal and session:

```
RAW_DATA/
└── SHEEP001/
    └── SESSION001/
        ├── imu.csv                 # 32 Hz Accel (m/s²) and Gyro (rad/s)
        ├── magnetometer.csv        # 10 Hz AK09916 3-axis magnetic flux (µT)
        ├── temperature.csv         # 1 Hz TMP117 contact temperature (°C)
        ├── metadata.json           # Hardware specs, collar fit notes, calibration offsets
        └── video_reference.json    # Camera A and B filenames, sync frame timecodes
```

*Note: Raw measurements are preserved immutably without modification.*

