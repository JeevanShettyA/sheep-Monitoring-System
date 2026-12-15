#!/usr/bin/env python3
"""
Kuristra Precision Livestock Monitoring
Post-Processing & Temporal Smoothing Pipeline

In real-world collar deployment, 7.0-second sliding windows evaluated every 1.0 second
produce sequential predictions: y_1, y_2, ..., y_T.

Without post-processing, brief sensor noise or collar shifts cause classification flicker
(e.g., a single 1-second 'RUNNING' window amidst 15 minutes of continuous 'LYING').

This module provides:
  1. Sliding-window Majority Voting (mode filtering over 3 to 7 consecutive predictions).
  2. Transition Matrix (HMM / rule-based) consistency enforcement.
  3. Continuous Behavioural Bout Aggregator (calculating start, end, duration, and filtering sub-threshold micro-bouts).
"""

import sys
import argparse
import logging
from typing import List, Dict, Any, Tuple
import numpy as np
import pandas as pd
from scipy.stats import mode

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("TemporalSmoothing")

# Minimum realistic biological bout durations (in seconds)
# Any bout detected below this threshold is flagged as transient noise or collar movement
MIN_BOUT_DURATIONS_SEC = {
    "LYING": 30.0,        # Sheep rarely lie down for under 30 seconds
    "STANDING": 5.0,      # Brief standing pauses are biologically valid
    "WALKING": 5.0,       # At least a few strides
    "RUNNING": 3.0,       # Short flight responses can be brief (3s)
    "GRAZING": 20.0,      # Meaningful grazing occurs in bouts >= 20s
    "RUMINATING": 60.0,   # Rumination chewing cycles typically persist >= 1-2 minutes
    "SCRATCHING": 3.0,    # Scratching against fence/ground is brief (3-15s)
    "UNKNOWN": 1.0
}

# Anatomically impossible / highly improbable 1-second direct transitions
DISALLOWED_IMMEDIATE_TRANSITIONS = {
    ("LYING", "RUNNING"),   # Sheep must stand up before running
    ("RUNNING", "LYING"),   # Sheep do not drop directly into lying from a run
    ("RUMINATING", "RUNNING") # Rumination ceases before sprint initiation
}

def apply_majority_vote_filter(predictions: List[str], window_size: int = 5) -> List[str]:
    """
    Applies an odd-sized sliding window mode filter to eliminate single-second flickers.
    """
    if window_size % 2 == 0:
        window_size += 1
    pad_len = window_size // 2

    # Pad boundaries with edge values
    padded = [predictions[0]] * pad_len + list(predictions) + [predictions[-1]] * pad_len
    smoothed = []

    for i in range(len(predictions)):
        window = padded[i : i + window_size]
        vals, counts = np.unique(window, return_counts=True)
        # Select mode (highest frequency in window)
        best_val = vals[np.argmax(counts)]
        smoothed.append(str(best_val))

    return smoothed

def apply_physiological_transition_rules(smoothed_preds: List[str]) -> List[str]:
    """
    Checks sequential state pairs against physiological transition constraints.
    If a disallowed instantaneous transition occurs (e.g. LYING -> RUNNING),
    the transition is interpolated with an intermediate state (e.g. STANDING).
    """
    corrected = list(smoothed_preds)
    for i in range(len(corrected) - 1):
        pair = (corrected[i], corrected[i + 1])
        if pair in DISALLOWED_IMMEDIATE_TRANSITIONS:
            if pair == ("LYING", "RUNNING"):
                # Insert STANDING as biomechanical bridge
                corrected[i + 1] = "STANDING"
            elif pair == ("RUNNING", "LYING"):
                corrected[i + 1] = "STANDING"
            elif pair == ("RUMINATING", "RUNNING"):
                corrected[i] = "STANDING"
    return corrected

def aggregate_behavioural_bouts(
    predictions: List[str],
    timestamps: List[str],
    stride_sec: float = 1.0,
    window_sec: float = 7.0
) -> List[Dict[str, Any]]:
    """
    Compresses 1-second sequential predictions into distinct continuous behavioural bouts.
    Applies minimum bout duration thresholds to filter collar noise.
    """
    if len(predictions) == 0:
        return []

    bouts = []
    current_label = predictions[0]
    bout_start_idx = 0

    for i in range(1, len(predictions)):
        if predictions[i] != current_label:
            duration = (i - bout_start_idx) * stride_sec + (window_sec - stride_sec)
            bouts.append({
                "activity": current_label,
                "start_time": timestamps[bout_start_idx],
                "end_time": timestamps[i - 1],
                "start_idx": bout_start_idx,
                "end_idx": i - 1,
                "duration_seconds": round(duration, 2),
                "is_biologically_valid": duration >= MIN_BOUT_DURATIONS_SEC.get(current_label, 5.0)
            })
            current_label = predictions[i]
            bout_start_idx = i

    # Last bout
    final_duration = (len(predictions) - bout_start_idx) * stride_sec + (window_sec - stride_sec)
    bouts.append({
        "activity": current_label,
        "start_time": timestamps[bout_start_idx],
        "end_time": timestamps[-1],
        "start_idx": bout_start_idx,
        "end_idx": len(predictions) - 1,
        "duration_seconds": round(final_duration, 2),
        "is_biologically_valid": final_duration >= MIN_BOUT_DURATIONS_SEC.get(current_label, 5.0)
    })

    return bouts

def main():
    parser = argparse.ArgumentParser(description="Temporal Smoothing and Bout Aggregator")
    parser.add_argument("--input", type=str, required=True, help="Path to predictions CSV (columns: timestamp, raw_label)")
    parser.add_argument("--output", type=str, default="smoothed_bouts.csv", help="Path to output bouts CSV")
    parser.add_argument("--filter_window", type=int, default=5, help="Majority vote filter window size (odd integer)")
    args = parser.parse_args()

    df = pd.read_csv(args.input)
    if "raw_label" not in df.columns or "timestamp" not in df.columns:
        logger.error("Input CSV must contain 'timestamp' and 'raw_label' columns.")
        sys.exit(1)

    raw_preds = df["raw_label"].tolist()
    timestamps = df["timestamp"].tolist()

    logger.info(f"Applying Majority Vote Filter (window={args.filter_window})...")
    smoothed = apply_majority_vote_filter(raw_preds, window_size=args.filter_window)

    logger.info("Applying Biomechanical Transition Constraints...")
    physio_corrected = apply_physiological_transition_rules(smoothed)

    logger.info("Aggregating into continuous behavioural bouts...")
    bouts = aggregate_behavioural_bouts(physio_corrected, timestamps)

    bout_df = pd.DataFrame(bouts)
    bout_df.to_csv(args.output, index=False)
    logger.info(f"Successfully generated {len(bout_df)} bouts ({bout_df['is_biologically_valid'].sum()} biologically valid). Saved to {args.output}")

if __name__ == "__main__":
    main()

