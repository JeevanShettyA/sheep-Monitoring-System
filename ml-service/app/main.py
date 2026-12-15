from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Optional
from app.models.classifier import ActivityClassifier
from app.models.anomaly import AnomalyDetector

app = FastAPI(
    title="Smart Sheep Monitoring ML Inference Service",
    description="Microservice for kinematic activity classification and behavioural anomaly detection",
    version="1.0.0"
)

# Instantiate models
classifier = ActivityClassifier()
anomaly_detector = AnomalyDetector()

class ActivityInferenceRequest(BaseModel):
    accelMagnitude: float = Field(..., description="Magnitude of 3-axis accelerometer (g)")
    gyroMagnitude: float = Field(..., description="Magnitude of 3-axis gyroscope (rad/s)")
    movementIntensity: float = Field(..., description="RMS or dynamic movement intensity")
    pitch: float = Field(..., description="Collar pitch angle in degrees")
    roll: float = Field(..., description="Collar roll angle in degrees")

class ActivityInferenceResponse(BaseModel):
    activity: str
    confidence: float
    modelVersion: str = "v1.0-rf"

class AnomalyInferenceRequest(BaseModel):
    avgIntensity: float
    restingRatio: float
    tempVariance: float

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "sheep-ml-service",
        "modelsLoaded": ["ActivityClassifier_RandomForest", "AnomalyDetector_IsolationForest"]
    }

@app.post("/predict-activity", response_model=ActivityInferenceResponse)
def predict_activity(req: ActivityInferenceRequest):
    try:
        activity, confidence = classifier.predict(
            accel_mag=req.accelMagnitude,
            gyro_mag=req.gyroMagnitude,
            intensity=req.movementIntensity,
            pitch=req.pitch,
            roll=req.roll
        )
        return ActivityInferenceResponse(
            activity=activity,
            confidence=round(confidence, 3),
            modelVersion="v1.0-rf"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/detect-anomalies")
def detect_anomalies(req: AnomalyInferenceRequest):
    try:
        result = anomaly_detector.detect(
            avg_intensity=req.avgIntensity,
            resting_ratio=req.restingRatio,
            temp_variance=req.tempVariance
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=False)

