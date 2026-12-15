#!/usr/bin/env python3
"""
Kuristra Precision Livestock Monitoring
Animal-Independent Dataset Splitter

This script partitions extracted features into Train (70%), Validation (15%),
and Test (15%) subsets strictly grouped by animal ID (`sheep_id`).

SCIENTIFIC GUARANTEE:
No overlapping windows or samples from the same animal appear across multiple splits.
This prevents optimistic performance bias (data leakage) and validates genuine
generalization across unseen sheep.
"""

import os
import sys
import argparse
import logging
from typing import Tuple, List, Dict
import pandas as pd
import numpy as np
from sklearn.model_selection import GroupShuffleSplit

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("DatasetSplitter")

def perform_animal_independent_split(
    features_df: pd.DataFrame,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    random_state: int = 42
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """
    Partitions the feature dataframe by `sheep_id` using two-stage GroupShuffleSplit.
    """
    assert np.isclose(train_ratio + val_ratio + test_ratio, 1.0), "Split ratios must sum to 1.0"
    if "sheep_id" not in features_df.columns:
        raise ValueError("Missing required column 'sheep_id' in features dataset.")
    if "label" not in features_df.columns:
        raise ValueError("Missing required column 'label' in features dataset.")

    unique_sheep = features_df["sheep_id"].unique()
    n_sheep = len(unique_sheep)
    logger.info(f"Total available sheep in dataset: {n_sheep} ({list(unique_sheep)})")

    if n_sheep < 3:
        raise ValueError(
            f"Cannot perform animal-independent 3-way split with only {n_sheep} sheep. "
            "Minimum 3 distinct sheep are required (recommended: 10+ for statistical power)."
        )

    # First split: Separate Train (70%) vs Temp (30% for Val + Test)
    temp_ratio = val_ratio + test_ratio
    gss1 = GroupShuffleSplit(n_splits=1, test_size=temp_ratio, random_state=random_state)
    train_idx, temp_idx = next(gss1.split(features_df, groups=features_df["sheep_id"]))

    train_df = features_df.iloc[train_idx].copy()
    temp_df = features_df.iloc[temp_idx].copy()

    # Second split: Divide Temp into Validation (50% of Temp = 15% overall) and Test (50% of Temp = 15% overall)
    rel_test_ratio = test_ratio / temp_ratio
    gss2 = GroupShuffleSplit(n_splits=1, test_size=rel_test_ratio, random_state=random_state)
    val_rel_idx, test_rel_idx = next(gss2.split(temp_df, groups=temp_df["sheep_id"]))

    val_df = temp_df.iloc[val_rel_idx].copy()
    test_df = temp_df.iloc[test_rel_idx].copy()

    # Integrity verification
    train_sheep = set(train_df["sheep_id"].unique())
    val_sheep = set(val_df["sheep_id"].unique())
    test_sheep = set(test_df["sheep_id"].unique())

    logger.info(f"Train Sheep ({len(train_sheep)}): {sorted(list(train_sheep))}")
    logger.info(f"Validation Sheep ({len(val_sheep)}): {sorted(list(val_sheep))}")
    logger.info(f"Test Sheep ({len(test_sheep)}): {sorted(list(test_sheep))}")

    # Check mutual exclusivity
    overlap_tv = train_sheep.intersection(val_sheep)
    overlap_tt = train_sheep.intersection(test_sheep)
    overlap_vt = val_sheep.intersection(test_sheep)

    if overlap_tv or overlap_tt or overlap_vt:
        raise RuntimeError(
            f"CRITICAL LEAKAGE DETECTED! Overlap found: TV={overlap_tv}, TT={overlap_tt}, VT={overlap_vt}"
        )

    logger.info("Animal-independence verified: Zero animal overlap between splits.")
    return train_df, val_df, test_df

def print_split_summary(train_df: pd.DataFrame, val_df: pd.DataFrame, test_df: pd.DataFrame):
    """Prints class distribution statistics across splits."""
    all_classes = sorted(list(set(train_df["label"]).union(set(val_df["label"])).union(set(test_df["label"]))))
    
    summary = []
    for cls in all_classes:
        n_tr = (train_df["label"] == cls).sum()
        pct_tr = n_tr / len(train_df) * 100 if len(train_df) > 0 else 0
        n_val = (val_df["label"] == cls).sum()
        pct_val = n_val / len(val_df) * 100 if len(val_df) > 0 else 0
        n_te = (test_df["label"] == cls).sum()
        pct_te = n_te / len(test_df) * 100 if len(test_df) > 0 else 0

        summary.append({
            "Activity Class": cls,
            "Train N (%)": f"{n_tr} ({pct_tr:.1f}%)",
            "Val N (%)": f"{n_val} ({pct_val:.1f}%)",
            "Test N (%)": f"{n_te} ({pct_te:.1f}%)",
            "Total Windows": n_tr + n_val + n_te
        })

    summary_df = pd.DataFrame(summary)
    print("\n--- Split Representation Summary ---")
    print(summary_df.to_markdown(index=False))
    print(f"\nTotal Windows: Train={len(train_df)}, Val={len(val_df)}, Test={len(test_df)}")

def main():
    parser = argparse.ArgumentParser(description="Animal-Independent Feature Dataset Splitter")
    parser.add_argument("--features", type=str, required=True, help="Path to extracted_features.parquet or .csv")
    parser.add_argument("--output_dir", type=str, default="sheep_activity_dataset/dataset_splits", help="Base output directory")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for reproducibility")
    args = parser.parse_args()

    if not os.path.exists(args.features):
        logger.error(f"Features file not found: {args.features}")
        sys.exit(1)

    if args.features.endswith(".parquet"):
        df = pd.read_parquet(args.features)
    else:
        df = pd.read_csv(args.features)

    train_df, val_df, test_df = perform_animal_independent_split(df, random_state=args.seed)
    print_split_summary(train_df, val_df, test_df)

    # Save to respective subfolders
    for split_name, split_df in [("train", train_df), ("validation", val_df), ("test", test_df)]:
        split_path = os.path.join(args.output_dir, split_name)
        os.makedirs(split_path, exist_ok=True)
        out_parquet = os.path.join(split_path, f"{split_name}_features.parquet")
        out_csv = os.path.join(split_path, f"{split_name}_features.csv")
        split_df.to_parquet(out_parquet, index=False)
        split_df.to_csv(out_csv, index=False)
        logger.info(f"Saved {split_name} split ({len(split_df)} windows) -> {out_parquet}")

if __name__ == "__main__":
    main()

