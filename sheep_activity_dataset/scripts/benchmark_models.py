#!/usr/bin/env python3
"""
Kuristra Precision Livestock Monitoring
Machine Learning Model Benchmark Pipeline

Evaluates Random Forest, XGBoost, Support Vector Machine (SVM), and k-NN
on Animal-Independent test splits.
Evaluates 3 feature subsets:
  1. Accelerometer-only features
  2. Gyroscope-only features
  3. Accelerometer + Gyroscope features (6-DOF)
  4. 9-Axis features (including Magnetometer if present)

Outputs:
  - Macro F1, Weighted F1, Per-class Precision/Recall/F1
  - Confusion Matrix (normalized & raw)
  - Inference Latency (ms per 7s window)
  - Memory Footprint / Model Serialization Size
"""

import os
import sys
import time
import json
import argparse
import logging
from typing import Dict, List, Tuple, Any
import numpy as np
import pandas as pd
import joblib

from sklearn.preprocessing import StandardScaler, LabelEncoder
from sklearn.ensemble import RandomForestClassifier
from sklearn.svm import SVC
from sklearn.neighbors import KNeighborsClassifier
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    accuracy_score,
    f1_score,
    precision_score,
    recall_score
)
import xgboost as xgb

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("ModelBenchmark")

PRIMARY_CLASSES = [
    "WALKING", "RUNNING", "STANDING", "LYING",
    "GRAZING", "RUMINATING", "SCRATCHING", "UNKNOWN"
]

def filter_feature_subsets(all_features: List[str]) -> Dict[str, List[str]]:
    """Partitions feature columns into Accelerometer, Gyroscope, and Combined sets."""
    acc_features = [f for f in all_features if any(p in f for p in ["acc_x", "acc_y", "acc_z", "acc_mag", "sma_acc", "jerk", "pitch", "roll"])]
    gyro_features = [f for f in all_features if any(p in f for p in ["gyr_x", "gyr_y", "gyr_z", "gyr_mag", "sma_gyr"])]
    acc_gyro_features = sorted(list(set(acc_features + gyro_features)))
    
    mag_features = [f for f in all_features if any(p in f for p in ["mag_x", "mag_y", "mag_z", "mag_mag", "yaw"])]
    all_9axis = sorted(list(set(acc_gyro_features + mag_features)))

    subsets = {
        "acc_only": acc_features,
        "gyro_only": gyro_features,
        "acc_gyro_6dof": acc_gyro_features,
    }
    if len(mag_features) > 0:
        subsets["full_9axis"] = all_9axis
        
    return subsets

def get_models() -> Dict[str, Any]:
    """Initializes competitive classifiers configured for tabular time-series features."""
    return {
        "RandomForest": RandomForestClassifier(
            n_estimators=100,
            max_depth=15,
            min_samples_split=5,
            min_samples_leaf=2,
            class_weight="balanced",
            random_state=42,
            n_jobs=-1
        ),
        "XGBoost": xgb.XGBClassifier(
            n_estimators=100,
            max_depth=6,
            learning_rate=0.1,
            subsample=0.8,
            colsample_bytree=0.8,
            random_state=42,
            tree_method="hist",
            eval_metric="mlogloss"
        ),
        "SVM_RBF": SVC(
            C=10.0,
            kernel="rbf",
            gamma="scale",
            class_weight="balanced",
            probability=True,
            random_state=42
        ),
        "kNN_k5": KNeighborsClassifier(
            n_neighbors=5,
            weights="distance",
            n_jobs=-1
        )
    }

def benchmark_single_model(
    model_name: str,
    clf: Any,
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
    label_encoder: LabelEncoder,
    needs_scaling: bool = True
) -> Dict[str, Any]:
    """Trains, benchmarks latency, evaluates test performance, and returns structured metrics."""
    logger.info(f"Benchmarking {model_name}...")
    
    if needs_scaling:
        scaler = StandardScaler()
        X_train_scaled = scaler.fit_transform(X_train)
        X_test_scaled = scaler.transform(X_test)
    else:
        scaler = None
        X_train_scaled = X_train
        X_test_scaled = X_test

    # Measure Training Time
    t0 = time.perf_counter()
    clf.fit(X_train_scaled, y_train)
    train_time_sec = time.perf_counter() - t0

    # Measure Inference Latency (average across 100 iterations of single-sample inference)
    latencies = []
    n_benchmark_samples = min(100, len(X_test_scaled))
    for i in range(n_benchmark_samples):
        single_sample = X_test_scaled[i : i + 1]
        t_start = time.perf_counter()
        _ = clf.predict(single_sample)
        latencies.append((time.perf_counter() - t_start) * 1000.0)  # ms
    avg_latency_ms = float(np.mean(latencies))
    p95_latency_ms = float(np.percentile(latencies, 95))

    # Evaluate on full test set
    y_pred = clf.predict(X_test_scaled)

    acc = float(accuracy_score(y_test, y_pred))
    macro_f1 = float(f1_score(y_test, y_pred, average="macro", zero_division=0))
    weighted_f1 = float(f1_score(y_test, y_pred, average="weighted", zero_division=0))
    macro_prec = float(precision_score(y_test, y_pred, average="macro", zero_division=0))
    macro_rec = float(recall_score(y_test, y_pred, average="macro", zero_division=0))

    cm = confusion_matrix(y_test, y_pred, labels=range(len(label_encoder.classes_)))
    cm_norm = confusion_matrix(y_test, y_pred, labels=range(len(label_encoder.classes_)), normalize="true")

    # Per-class metrics
    class_report = classification_report(
        y_test, y_pred,
        target_names=label_encoder.classes_,
        output_dict=True,
        zero_division=0
    )

    return {
        "model_name": model_name,
        "train_time_sec": round(train_time_sec, 3),
        "avg_latency_ms": round(avg_latency_ms, 3),
        "p95_latency_ms": round(p95_latency_ms, 3),
        "accuracy": round(acc, 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "macro_precision": round(macro_prec, 4),
        "macro_recall": round(macro_rec, 4),
        "confusion_matrix": cm.tolist(),
        "confusion_matrix_norm": [[round(val, 3) for val in row] for row in cm_norm],
        "per_class": {
            cls: {
                "precision": round(class_report[cls]["precision"], 3),
                "recall": round(class_report[cls]["recall"], 3),
                "f1_score": round(class_report[cls]["f1-score"], 3),
                "support": class_report[cls]["support"]
            }
            for cls in label_encoder.classes_ if cls in class_report
        },
        "trained_model": clf,
        "scaler": scaler
    }

def main():
    parser = argparse.ArgumentParser(description="Benchmark Sheep Activity Classifiers")
    parser.add_argument("--train", type=str, default="sheep_activity_dataset/dataset_splits/train/train_features.parquet")
    parser.add_argument("--test", type=str, default="sheep_activity_dataset/dataset_splits/test/test_features.parquet")
    parser.add_argument("--output_dir", type=str, default="sheep_activity_dataset/reports/benchmark_results")
    args = parser.parse_args()

    os.makedirs(args.output_dir, exist_ok=True)

    if not os.path.exists(args.train) or not os.path.exists(args.test):
        logger.error("Train or test features not found! Please run split_dataset.py first.")
        sys.exit(1)

    train_df = pd.read_parquet(args.train) if args.train.endswith(".parquet") else pd.read_csv(args.train)
    test_df = pd.read_parquet(args.test) if args.test.endswith(".parquet") else pd.read_csv(args.test)

    meta_cols = ["window_id", "sheep_id", "collar_id", "session_id", "start_time", "end_time", "label", "purity", "n_samples"]
    feat_cols = [c for c in train_df.columns if c not in meta_cols]

    logger.info(f"Loaded {len(train_df)} train windows, {len(test_df)} test windows across {len(feat_cols)} features.")

    # Encode labels
    le = LabelEncoder()
    # Ensure all primary classes are part of vocabulary
    le.fit(list(set(train_df["label"]).union(set(test_df["label"])).union(set(PRIMARY_CLASSES))))
    
    y_train = le.transform(train_df["label"])
    y_test = le.transform(test_df["label"])

    subsets = filter_feature_subsets(feat_cols)
    results = {}

    for subset_name, subset_feats in subsets.items():
        logger.info(f"\n================ Running Benchmark for Feature Set: {subset_name} ({len(subset_feats)} features) ================")
        X_train_sub = train_df[subset_feats].values
        X_test_sub = test_df[subset_feats].values

        models = get_models()
        results[subset_name] = {}

        for model_name, clf in models.items():
            needs_scaling = model_name in ["SVM_RBF", "kNN_k5"]
            res = benchmark_single_model(
                model_name=model_name,
                clf=clf,
                X_train=X_train_sub,
                y_train=y_train,
                X_test=X_test_sub,
                y_test=y_test,
                label_encoder=le,
                needs_scaling=needs_scaling
            )
            # Save artifact
            artifact_dir = os.path.join(args.output_dir, "artifacts", subset_name)
            os.makedirs(artifact_dir, exist_ok=True)
            joblib.dump(res["trained_model"], os.path.join(artifact_dir, f"{model_name}.joblib"))
            if res["scaler"] is not None:
                joblib.dump(res["scaler"], os.path.join(artifact_dir, f"{model_name}_scaler.joblib"))

            # Remove model objects from serializable dictionary
            del res["trained_model"]
            del res["scaler"]
            results[subset_name][model_name] = res

    # Save summary json
    summary_path = os.path.join(args.output_dir, "benchmark_metrics.json")
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump({
            "classes": list(le.classes_),
            "results": results
        }, f, indent=2)

    logger.info(f"Benchmark results successfully written to {summary_path}")

if __name__ == "__main__":
    main()

