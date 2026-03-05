"""
Triage service: rules-based safety layer + ML prediction + explainability.
Uses patient_data.csv and the same logic as triage_system.py.
"""
import pickle
import logging
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline

# Severity levels for the UI (RED = most urgent)
SEVERITY_LEVELS = ["RED", "ORANGE", "YELLOW", "GREEN"]
NUMERIC_FEATURES = ["age", "heart_rate", "blood_pressure", "temperature"]
CATEGORICAL_FEATURES = ["gender", "chief_complaint", "medical_history"]
LABEL_MAP = {"Critical": "RED", "Moderate": "ORANGE", "Low": "YELLOW"}  # CSV labels -> severity

logger = logging.getLogger(__name__)

# Project root (parent of backend/)
PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = PROJECT_ROOT / "patient_data.csv"
MODEL_CACHE_PATH = Path(__file__).resolve().parent / "model_cache.pkl"


def load_patient_data(file_path: str | Path | None = None) -> pd.DataFrame:
    path = Path(file_path) if file_path else DATA_PATH
    if not path.is_absolute():
        path = PROJECT_ROOT / path
    if not path.exists():
        raise FileNotFoundError(f"Patient data not found: {path}")
    return pd.read_csv(path)


def _build_preprocessor():
    numeric_transformer = Pipeline(steps=[
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
    ])
    categorical_transformer = Pipeline(steps=[
        ("imputer", SimpleImputer(strategy="constant", fill_value="missing")),
        ("onehot", OneHotEncoder(handle_unknown="ignore")),
    ])
    return ColumnTransformer(
        transformers=[
            ("num", numeric_transformer, NUMERIC_FEATURES),
            ("cat", categorical_transformer, CATEGORICAL_FEATURES),
        ]
    )


def preprocess_data(data: pd.DataFrame):
    preprocessor = _build_preprocessor()
    X = data.drop("triage_level", axis=1)
    y = data["triage_level"]
    X_processed = preprocessor.fit_transform(X)
    return X_processed, y, preprocessor


def train_triage_model(X_train: np.ndarray, y_train: pd.Series) -> RandomForestClassifier:
    model = RandomForestClassifier(n_estimators=100, random_state=42)
    model.fit(X_train, y_train)
    return model


def rules_based_severity(patient: dict[str, Any]) -> tuple[str, list[str]]:
    """
    Returns (severity, list of reason strings).
    RED = immediately life-threatening (critical vitals or high-risk symptom + abnormal vitals).
    ORANGE = urgent, not immediately critical. Medium symptoms never push to RED.
    """
    reasons: list[str] = []
    chief = (patient.get("chief_complaint") or "").lower()
    hr = _num(patient.get("heart_rate"))
    bp = _num(patient.get("blood_pressure"))
    temp = _num(patient.get("temperature"))
    age = _num(patient.get("age"))
    o2 = _num(patient.get("oxygen_saturation"))
    gcs = _num(patient.get("glasgow_coma_scale"))
    rr = _num(patient.get("respiratory_rate"))

    high_priority_symptoms = [
        "chest pain", "shortness of breath", "severe bleeding",
        "stroke symptoms", "heart attack",
    ]
    medium_priority_symptoms = [
        "abdominal pain", "head injury", "moderate bleeding",
        "fever", "vomiting",
    ]
    has_high_symptom = any(s in chief for s in high_priority_symptoms)
    has_medium_symptom = any(s in chief for s in medium_priority_symptoms)

    # --- Critical vitals: by themselves justify RED ---
    critical_vital = False
    if o2 is not None and o2 < 90:
        critical_vital = True
        reasons.append("Low oxygen saturation (needs urgent support)")
    if gcs is not None and gcs < 13:
        critical_vital = True
        reasons.append("Low Glasgow Coma Scale (possible neurological emergency)")
    if bp is not None and bp < 90:
        critical_vital = True
        reasons.append("Low blood pressure (shock range)")
    if hr is not None and (hr < 50 or hr > 140):
        critical_vital = True
        reasons.append("Heart rate in critical range")

    # --- Abnormal (concerning) vitals: support RED when combined with high-risk symptom ---
    abnormal_vital = False
    if hr is not None and (hr > 100 or hr < 60) and not critical_vital:
        abnormal_vital = True
        reasons.append("Heart rate outside normal range")
    if bp is not None and (bp > 160 or (bp < 100 and bp >= 90)) and not critical_vital:
        abnormal_vital = True
        reasons.append("Blood pressure concerning")
    if o2 is not None and 90 <= o2 < 94:
        abnormal_vital = True
        reasons.append("Oxygen saturation on the low side")
    if rr is not None and (rr > 22 or rr < 10):
        abnormal_vital = True
        reasons.append("Respiratory rate abnormal")

    # --- RED only if: critical vital OR (high-risk symptom AND abnormal/critical vital) ---
    if critical_vital:
        level = 1  # RED
    elif has_high_symptom and (abnormal_vital or critical_vital):
        level = 1  # RED: e.g. chest pain + low BP or high HR
        if not any("oxygen" in r.lower() or "glasgow" in r.lower() or "shock" in r.lower() or "critical" in r.lower() for r in reasons):
            reasons.insert(0, "High-priority symptom with concerning vitals")
    elif has_high_symptom:
        level = 2  # ORANGE: high-risk symptom but vitals stable
        reasons.insert(0, "High-priority symptom; vitals currently stable (needs prompt assessment)")
    elif has_medium_symptom:
        level = 2  # ORANGE at most
        reasons.append("Medium-priority symptom")
    else:
        level = 4  # Start GREEN; vitals may raise to YELLOW/ORANGE

    # --- Non-critical vital effects (never force RED by themselves) ---
    if level > 1 and hr is not None and (hr > 100 or hr < 60):
        level = min(level, 2)
    if level > 1 and bp is not None and (bp > 160 or bp < 100):
        level = min(level, 2)
    if level > 2 and temp is not None:
        if temp > 39 or temp < 35:
            level = min(level, 2)
            reasons.append("High fever or hypothermia")
        elif temp > 38 or temp < 36:
            level = min(level, 3)
            reasons.append("Fever or low temperature")
    if level > 2 and age is not None and age >= 65:
        level = min(level, 3)
        reasons.append("Age risk factor (65+)")
    if level > 2 and rr is not None and (rr > 24 or rr < 8):
        level = min(level, 2)
        if not any("Respiratory" in r for r in reasons):
            reasons.append("Abnormal respiratory rate")

    if level == 4 and not reasons:
        reasons.append("Stable vitals and no high-risk symptoms")
    severity = SEVERITY_LEVELS[level - 1]
    return severity, reasons


def _num(v: Any) -> float | None:
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


class TriageService:
    def __init__(self):
        self.model: RandomForestClassifier | None = None
        self.preprocessor = None
        self.feature_names: list[str] = []
        self.queue: list[dict] = []
        self._waiting_minutes: dict[str, int] = {}
        self._load_or_train()

    def _load_or_train(self):
        if MODEL_CACHE_PATH.exists():
            try:
                with open(MODEL_CACHE_PATH, "rb") as f:
                    data = pickle.load(f)
                self.model = data["model"]
                self.preprocessor = data["preprocessor"]
                self.feature_names = data.get("feature_names", [])
                logger.info("Loaded cached triage model")
                return
            except Exception as e:
                logger.warning("Failed to load cached model: %s", e)
        self._train()

    def _train(self):
        df = load_patient_data()
        X, y, self.preprocessor = preprocess_data(df)
        X_train, _, y_train, _ = train_test_split(X, y, test_size=0.2, random_state=42)
        self.model = train_triage_model(X_train, y_train)
        # Build feature names for explainability
        num_names = list(NUMERIC_FEATURES)
        cat_names = list(
            self.preprocessor.named_transformers_["cat"]
            .named_steps["onehot"]
            .get_feature_names_out(CATEGORICAL_FEATURES)
        )
        self.feature_names = num_names + cat_names
        try:
            MODEL_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)  # backend/
            with open(MODEL_CACHE_PATH, "wb") as f:
                pickle.dump({
                    "model": self.model,
                    "preprocessor": self.preprocessor,
                    "feature_names": self.feature_names,
                }, f)
        except Exception as e:
            logger.warning("Could not cache model: %s", e)
        logger.info("Trained and cached triage model")

    def _patient_to_row(self, patient: dict) -> pd.DataFrame:
        row = pd.DataFrame([{
            "age": patient.get("age"),
            "heart_rate": patient.get("heart_rate"),
            "blood_pressure": patient.get("blood_pressure"),
            "temperature": patient.get("temperature"),
            "gender": patient.get("gender", "Unknown"),
            "chief_complaint": patient.get("chief_complaint", "unknown"),
            "medical_history": patient.get("medical_history", "None"),
        }])
        return row

    def _predict_severity_ml(self, patient: dict) -> tuple[str, dict[str, float]]:
        """Returns (severity, proba_dict)."""
        if self.model is None or self.preprocessor is None:
            return "YELLOW", {}
        row = self._patient_to_row(patient)
        try:
            X = self.preprocessor.transform(row)
        except Exception:
            return "YELLOW", {}
        pred = self.model.predict(X)[0]
        proba = self.model.predict_proba(X)[0]
        classes = list(self.model.classes_)
        severity = LABEL_MAP.get(pred, "YELLOW")
        proba_dict = dict(zip(classes, [float(p) for p in proba]))
        return severity, proba_dict

    def _explain_ml(self, patient: dict) -> list[str]:
        """Top contributing features from the model."""
        if self.model is None or self.preprocessor is None or not self.feature_names:
            return []
        row = self._patient_to_row(patient)
        try:
            X = self.preprocessor.transform(row)
        except Exception:
            return []
        imp = self.model.feature_importances_
        indices = np.argsort(imp)[::-1][:5]
        explanations = []
        for i in indices:
            if i < len(self.feature_names) and imp[i] > 0:
                name = self.feature_names[i]
                # Simplify one-hot names for display
                if "chief_complaint" in name or "medical_history" in name or "gender" in name:
                    name = name.replace("x0", "gender").replace("x1", "chief_complaint").replace("x2", "medical_history")
                explanations.append(f"Model weight: {name} ({imp[i]:.2f})")
        return explanations

    def evaluate(self, patient: dict) -> dict:
        """
        Full evaluation: rules + ML, severity, and explainability.
        Returns dict with severity, reasons, ml_severity, ml_proba, explanations, etc.
        """
        rules_severity, rules_reasons = rules_based_severity(patient)
        ml_severity, ml_proba = self._predict_severity_ml(patient)
        ml_explanations = self._explain_ml(patient)

        # Combined severity: take the more urgent of rules vs ML, but never let ML alone push to RED
        order = {s: i for i, s in enumerate(SEVERITY_LEVELS)}
        more_urgent = rules_severity if order[rules_severity] <= order[ml_severity] else ml_severity
        combined = more_urgent if (more_urgent != "RED" or rules_severity == "RED") else rules_severity
        explanations = list(rules_reasons)
        if ml_explanations:
            explanations.append("ML factors: " + "; ".join(ml_explanations[:3]))

        return {
            "severity": combined,
            "rules_severity": rules_severity,
            "rules_reasons": rules_reasons,
            "ml_severity": ml_severity,
            "ml_proba": ml_proba,
            "explanations": explanations,
        }

    def add_to_queue(self, patient_id: str, patient: dict, evaluation: dict) -> None:
        self.queue.append({
            "patient_id": patient_id,
            "patient": patient,
            "severity": evaluation["severity"],
            "evaluation": evaluation,
            "arrival_time": pd.Timestamp.now().isoformat(),
        })
        self._waiting_minutes[patient_id] = 0
        self._sort_queue()

    def _sort_queue(self) -> None:
        order = {s: i for i, s in enumerate(SEVERITY_LEVELS)}
        self.queue.sort(key=lambda x: (order.get(x["severity"], 99), -self._waiting_minutes.get(x["patient_id"], 0)))

    def get_queue(self) -> list[dict]:
        return list(self.queue)

    def remove_from_queue(self, patient_id: str) -> bool:
        self.queue = [q for q in self.queue if q["patient_id"] != patient_id]
        self._waiting_minutes.pop(patient_id, None)
        return True

    def tick_waiting_times(self) -> None:
        for q in self.queue:
            pid = q["patient_id"]
            self._waiting_minutes[pid] = self._waiting_minutes.get(pid, 0) + 1
        self._sort_queue()
