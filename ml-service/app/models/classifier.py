import os
import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier

MODEL_PATH = os.path.join(os.path.dirname(__file__), 'activity_rf.joblib')

class ActivityClassifier:
    def __init__(self):
        self.classes = ['GRAZING', 'WALKING', 'RESTING', 'STANDING', 'LYING', 'RUNNING']
        self.model = self._load_or_train()

    def _load_or_train(self):
        if os.path.exists(MODEL_PATH):
            try:
                return joblib.load(MODEL_PATH)
            except Exception:
                pass
        
        # Train baseline RandomForest model on synthetic sheep kinematic feature distributions
        # Features: [accel_magnitude, gyro_magnitude, movement_intensity, pitch, roll]
        np.random.seed(42)
        X = []
        y = []

        # Synthetic samples per activity
        # GRAZING: slight movement, pitch downwards (-25 deg), steady acceleration
        for _ in range(300):
            X.append([1.0 + np.random.normal(0, 0.08), np.random.normal(0.4, 0.1), np.random.normal(0.6, 0.15), np.random.normal(-25, 6), np.random.normal(0, 5)])
            y.append('GRAZING')

        # WALKING: rhythmic dynamic acceleration, moderate movement intensity, level pitch
        for _ in range(300):
            X.append([1.0 + np.random.normal(0.3, 0.15), np.random.normal(1.1, 0.2), np.random.normal(1.6, 0.3), np.random.normal(5, 8), np.random.normal(0, 8)])
            y.append('WALKING')

        # RUNNING: high dynamic acceleration, high gyro magnitude, high intensity
        for _ in range(300):
            X.append([1.0 + np.random.normal(1.2, 0.4), np.random.normal(2.8, 0.5), np.random.normal(3.8, 0.6), np.random.normal(12, 10), np.random.normal(0, 12)])
            y.append('RUNNING')

        # STANDING: ~1.0g gravity baseline, very low gyro, level pitch
        for _ in range(300):
            X.append([1.0 + np.random.normal(0, 0.02), np.random.normal(0.08, 0.03), np.random.normal(0.2, 0.05), np.random.normal(8, 4), np.random.normal(0, 3)])
            y.append('STANDING')

        # LYING: ~1.0g gravity, zero movement, significant roll or pitch tilt
        for _ in range(300):
            X.append([1.0 + np.random.normal(0, 0.01), np.random.normal(0.03, 0.02), np.random.normal(0.05, 0.02), np.random.normal(35, 10), np.random.normal(45, 12)])
            y.append('LYING')

        # RESTING: ~1.0g gravity, minimal movement, upright posture
        for _ in range(300):
            X.append([1.0 + np.random.normal(0, 0.02), np.random.normal(0.04, 0.02), np.random.normal(0.1, 0.04), np.random.normal(0, 4), np.random.normal(0, 4)])
            y.append('RESTING')

        X = np.array(X)
        y = np.array(y)

        clf = RandomForestClassifier(n_estimators=50, max_depth=8, random_state=42)
        clf.fit(X, y)
        os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
        joblib.dump(clf, MODEL_PATH)
        return clf

    def predict(self, accel_mag: float, gyro_mag: float, intensity: float, pitch: float, roll: float):
        features = np.array([[accel_mag, gyro_mag, intensity, pitch, roll]])
        probs = self.model.predict_proba(features)[0]
        max_idx = np.argmax(probs)
        confidence = float(probs[max_idx])

        # If model confidence is low, assign UNKNOWN to prevent erroneous classifications
        if confidence < 0.60:
            return 'UNKNOWN', confidence

        return self.model.classes_[max_idx], confidence

