# Processed Telemetry & Feature Representations

- `synchronized/`: Millisecond-aligned sensor streams synchronized with video frame timecodes.
- `cleaned/`: Artifact-flagged data passing the 14-point quality inspection.
- `windows/`: Segmented temporal windows (5s, 7s, 10s, 30s, 60s) filtered by the 90% purity rule.
- `extracted_features/`: Multi-domain kinematic feature vectors (78 features: time-domain, Butterworth 0.5Hz gravity separation, pitch/roll orientation, FFT spectral energy/entropy).

