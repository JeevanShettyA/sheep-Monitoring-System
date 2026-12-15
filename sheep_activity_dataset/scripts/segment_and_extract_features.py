"""
Kuristra Precision Feature Extraction Pipeline
Segments raw 32 Hz IMU streams into 7-second windows (1s stride) and extracts
rigorous time-domain, frequency-domain, and orientation features.
"""

import numpy as np
import pandas as pd
from scipy import signal
from typing import Dict, List, Any, Optional

FS = 32.0                       # Sampling frequency: 32 Hz
WINDOW_LEN = int(7.0 * FS)      # 7 seconds = 224 samples
WINDOW_STRIDE = int(1.0 * FS)   # 1 second stride = 32 samples
PURITY_THRESHOLD = 0.90         # 90% dominance purity rule

def compute_fft_features(data: np.ndarray, fs: float) -> Dict[str, float]:
    """Computes dominant frequency, spectral energy, spectral entropy, and sub-band energies."""
    n = len(data)
    # Apply Hann window to mitigate spectral leakage
    windowed = data * np.hanning(n)
    fft_vals = np.fft.rfft(windowed)
    fft_mag = np.abs(fft_vals)
    freqs = np.fft.rfftfreq(n, d=1.0 / fs)

    # Total spectral energy
    psd = (fft_mag ** 2) / n
    total_energy = float(np.sum(psd)) + 1e-12

    # Dominant frequency (peak frequency ignoring DC component at 0 Hz)
    if len(freqs) > 1:
        peak_idx = np.argmax(psd[1:]) + 1
        dominant_freq = float(freqs[peak_idx])
    else:
        dominant_freq = 0.0

    # Spectral entropy
    norm_psd = psd / total_energy
    norm_psd = norm_psd[norm_psd > 0]
    spectral_entropy = float(-np.sum(norm_psd * np.log2(norm_psd)))

    # Frequency-band energies
    # Band 1: 0.5 - 2.0 Hz (Step cycles, walking gait)
    # Band 2: 2.0 - 5.0 Hz (Fast locomotion, grazing head movement)
    # Band 3: 5.0 - 16.0 Hz (Rumination cud-chewing vibration, scratching bursts)
    b1_idx = (freqs >= 0.5) & (freqs < 2.0)
    b2_idx = (freqs >= 2.0) & (freqs < 5.0)
    b3_idx = (freqs >= 5.0) & (freqs <= 16.0)

    band1_energy = float(np.sum(psd[b1_idx]))
    band2_energy = float(np.sum(psd[b2_idx]))
    band3_energy = float(np.sum(psd[b3_idx]))

    return {
        'dominant_freq': dominant_freq,
        'spectral_energy': total_energy,
        'spectral_entropy': spectral_entropy,
        'band_0_5_to_2_hz': band1_energy,
        'band_2_to_5_hz': band2_energy,
        'band_5_to_16_hz': band3_energy,
    }

def extract_window_features(
    w_ax: np.ndarray, w_ay: np.ndarray, w_az: np.ndarray,
    w_gx: np.ndarray, w_gy: np.ndarray, w_gz: np.ndarray,
    w_mx: Optional[np.ndarray] = None,
    w_my: Optional[np.ndarray] = None,
    w_mz: Optional[np.ndarray] = None
) -> Dict[str, float]:
    """Calculates all 7-second time-domain, frequency-domain, and orientation metrics."""
    feats: Dict[str, float] = {}

    # 1. Derived signals
    accel_mag = np.sqrt(w_ax**2 + w_ay**2 + w_az**2)
    gyro_mag = np.sqrt(w_gx**2 + w_gy**2 + w_gz**2)

    # 2. Gravity separation via 0.5 Hz 3rd-order Butterworth low-pass filter
    sos = signal.butter(3, 0.5, btype='low', fs=FS, output='sos')
    g_x = signal.sosfiltfilt(sos, w_ax)
    g_y = signal.sosfiltfilt(sos, w_ay)
    g_z = signal.sosfiltfilt(sos, w_az)

    # Dynamic acceleration
    d_ax = w_ax - g_x
    d_ay = w_ay - g_y
    d_az = w_az - g_z
    dynamic_mag = np.sqrt(d_ax**2 + d_ay**2 + d_az**2)

    # Jerk (derivative of dynamic acceleration)
    jerk_mag = np.diff(dynamic_mag) * FS

    # Orientation (Pitch and Roll derived from estimated gravity vector)
    pitch = np.arctan2(g_y, np.sqrt(g_x**2 + g_z**2)) * (180.0 / np.pi)
    roll = np.arctan2(-g_x, g_z) * (180.0 / np.pi)

    feats['pitch_mean'] = float(np.mean(pitch))
    feats['pitch_std'] = float(np.std(pitch))
    feats['roll_mean'] = float(np.mean(roll))
    feats['roll_std'] = float(np.std(roll))

    # Signal Magnitude Area (SMA)
    feats['accel_sma'] = float(np.mean(np.abs(w_ax) + np.abs(w_ay) + np.abs(w_az)))
    feats['gyro_sma'] = float(np.mean(np.abs(w_gx) + np.abs(w_gy) + np.abs(w_gz)))

    # Jerk statistics
    feats['jerk_mean'] = float(np.mean(np.abs(jerk_mag)))
    feats['jerk_std'] = float(np.std(jerk_mag))
    feats['jerk_max'] = float(np.max(np.abs(jerk_mag)))

    # Cross-axis correlations
    feats['corr_ax_ay'] = float(np.corrcoef(w_ax, w_ay)[0, 1]) if np.std(w_ax) > 1e-4 and np.std(w_ay) > 1e-4 else 0.0
    feats['corr_ay_az'] = float(np.corrcoef(w_ay, w_az)[0, 1]) if np.std(w_ay) > 1e-4 and np.std(w_az) > 1e-4 else 0.0
    feats['corr_ax_az'] = float(np.corrcoef(w_ax, w_az)[0, 1]) if np.std(w_ax) > 1e-4 and np.std(w_az) > 1e-4 else 0.0

    # Channel loop for statistical and spectral features
    channels = {
        'ax': w_ax, 'ay': w_ay, 'az': w_az, 'accel_mag': accel_mag,
        'dyn_mag': dynamic_mag,
        'gx': w_gx, 'gy': w_gy, 'gz': w_gz, 'gyro_mag': gyro_mag,
    }

    if w_mx is not None and w_my is not None and w_mz is not None:
        mag_mag = np.sqrt(w_mx**2 + w_my**2 + w_mz**2)
        channels.update({'mx': w_mx, 'my': w_my, 'mz': w_mz, 'mag_mag': mag_mag})

    for ch_name, arr in channels.items():
        feats[f'{ch_name}_mean'] = float(np.mean(arr))
        feats[f'{ch_name}_std'] = float(np.std(arr))
        feats[f'{ch_name}_var'] = float(np.var(arr))
        feats[f'{ch_name}_min'] = float(np.min(arr))
        feats[f'{ch_name}_max'] = float(np.max(arr))
        feats[f'{ch_name}_range'] = float(np.ptp(arr))
        feats[f'{ch_name}_rms'] = float(np.sqrt(np.mean(arr**2)))
        feats[f'{ch_name}_median'] = float(np.median(arr))
        feats[f'{ch_name}_p25'] = float(np.percentile(arr, 25))
        feats[f'{ch_name}_p75'] = float(np.percentile(arr, 75))
        feats[f'{ch_name}_iqr'] = float(np.percentile(arr, 75) - np.percentile(arr, 25))

        # FFT spectral features (calculated on dynamic components and magnitudes)
        if ch_name in ['dyn_mag', 'accel_mag', 'gyro_mag', 'ay', 'az']:
            fft_f = compute_fft_features(arr, FS)
            for k, v in fft_f.items():
                feats[f'{ch_name}_{k}'] = v

    return feats

def segment_and_label_session(
    imu_df: pd.DataFrame,
    annotations_df: pd.DataFrame,
    sheep_id: str,
    session_id: str,
    include_magnetometer: bool = False
) -> pd.DataFrame:
    """
    Slides 7-second window (stride=1s) across IMU data.
    Enforces 90% dominance purity rule against ground-truth video annotations.
    """
    total_samples = len(imu_df)
    extracted_rows = []

    for start_idx in range(0, total_samples - WINDOW_LEN + 1, WINDOW_STRIDE):
        end_idx = start_idx + WINDOW_LEN
        w_df = imu_df.iloc[start_idx:end_idx]

        w_start_time = w_df['elapsed_sec'].iloc[0]
        w_end_time = w_df['elapsed_sec'].iloc[-1]
        w_duration = w_end_time - w_start_time

        # Match with annotations
        # Calculate overlap duration with annotated segments
        overlapping_annots = annotations_df[
            (annotations_df['start_elapsed_sec'] < w_end_time) &
            (annotations_df['end_elapsed_sec'] > w_start_time)
        ]

        assigned_activity = 'UNKNOWN'
        annot_confidence = 0.0

        for _, ann in overlapping_annots.iterrows():
            overlap_start = max(w_start_time, ann['start_elapsed_sec'])
            overlap_end = min(w_end_time, ann['end_elapsed_sec'])
            overlap_duration = max(0.0, overlap_end - overlap_start)

            if overlap_duration / w_duration >= PURITY_THRESHOLD:
                assigned_activity = ann['activity']
                annot_confidence = ann['confidence']
                break

        # Extract features
        w_ax = w_df['accel_x_ms2'].values
        w_ay = w_df['accel_y_ms2'].values
        w_az = w_df['accel_z_ms2'].values
        w_gx = w_df['gyro_x_rads'].values
        w_gy = w_df['gyro_y_rads'].values
        w_gz = w_df['gyro_z_rads'].values

        w_mx = w_df['mag_x_uT'].values if include_magnetometer and 'mag_x_uT' in w_df.columns else None
        w_my = w_df['mag_y_uT'].values if include_magnetometer and 'mag_y_uT' in w_df.columns else None
        w_mz = w_df['mag_z_uT'].values if include_magnetometer and 'mag_z_uT' in w_df.columns else None

        feats = extract_window_features(w_ax, w_ay, w_az, w_gx, w_gy, w_gz, w_mx, w_my, w_mz)

        # Meta identifiers
        row = {
            'sheep_id': sheep_id,
            'session_id': session_id,
            'window_start_sec': round(w_start_time, 3),
            'window_end_sec': round(w_end_time, 3),
            'ground_truth_activity': assigned_activity,
            'annotation_confidence': annot_confidence,
            'is_pure_window': assigned_activity != 'UNKNOWN',
        }
        row.update(feats)
        extracted_rows.append(row)

    return pd.DataFrame(extracted_rows)

if __name__ == '__main__':
    print(f"[Feature Extractor] Configured for 32 Hz, window={WINDOW_LEN} samples (7.0s), stride={WINDOW_STRIDE} (1.0s).")

