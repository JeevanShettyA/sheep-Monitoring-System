import os
import joblib
import numpy as np
from sklearn.ensemble import IsolationForest

ANOMALY_MODEL_PATH = os.path.join(os.path.dirname(__file__), 'anomaly_if.joblib')

class AnomalyDetector:
    def __init__(self):
        self.model = self._load_or_train()

    def _load_or_train(self):
        if os.path.exists(ANOMALY_MODEL_PATH):
            try:
                return joblib.load(ANOMALY_MODEL_PATH)
            except Exception:
                pass

        # Train baseline normal sheep mobility patterns
        # Features: [avg_movement_intensity, resting_hours_ratio, temp_variance]
        np.random.seed(42)
        normal_data = np.random.normal(loc=[1.2, 0.45, 0.4], scale=[0.3, 0.1, 0.1], size=(500, 3))
        
        iso = IsolationForest(contamination=0.05, random_state=42)
        iso.fit(normal_data)
        os.makedirs(os.path.dirname(ANOMALY_MODEL_PATH), exist_ok=True)
        joblib.dump(iso, ANOMALY_MODEL_PATH)
        return iso

    def detect(self, avg_intensity: float, resting_ratio: float, temp_variance: float):
        features = np.array([[avg_intensity, resting_ratio, temp_variance]])
        score = float(self.model.decision_function(features)[0])
        is_anomaly = bool(self.model.predict(features)[0] == -1)

        # Anomaly severity classification
        severity = 'NORMAL'
        if is_anomaly:
            severity = 'HIGH' if score < -0.15 else 'MEDIUM'

        return {
            'is_anomaly': is_anomaly,
            'anomaly_score': round(score, 4),
            'severity': severity,
            'details': 'Unusual rest duration or significant deviation from normal herd mobility baseline.' if is_anomaly else 'Within normal behavioural envelope.'
        }

