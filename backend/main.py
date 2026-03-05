"""
FastAPI backend for AI-Assisted ER Triage.
Endpoints: register patient, triage evaluation, live queue, CSV upload, audit log, analytics.
"""
import io
import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

import pandas as pd
from fastapi import FastAPI, File, HTTPException, Path, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from triage_service import TriageService, SEVERITY_LEVELS

# In-memory store (replace with DB in production)
audit_log: list[dict] = []
patient_registry: dict[str, dict] = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.triage = TriageService()
    yield
    # cleanup if needed

app = FastAPI(
    title="ER Triage API",
    description="AI-Assisted Patient Prioritisation in the Emergency Room",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Pydantic models ---

class TriageInput(BaseModel):
    age: int | None = Field(None, ge=0, le=120)
    gender: str | None = None
    chief_complaint: str | None = None
    heart_rate: int | None = Field(None, ge=0, le=300)
    blood_pressure: int | None = Field(None, ge=0, le=300)
    temperature: float | None = Field(None, ge=30.0, le=45.0)
    respiratory_rate: int | None = Field(None, ge=0, le=60)
    oxygen_saturation: int | None = Field(None, ge=0, le=100)
    glasgow_coma_scale: int | None = Field(None, ge=3, le=15)
    pain_score: int | None = Field(None, ge=0, le=10)
    medical_history: str | None = None


class PatientRegistration(BaseModel):
    name: str | None = None
    date_of_birth: str | None = None
    triage_data: TriageInput


class ClinicianFeedback(BaseModel):
    patient_id: str
    agreed: bool
    override_severity: str | None = None
    notes: str | None = None


# --- API ---

@app.get("/api/health")
def health():
    return {"status": "ok", "service": "er-triage"}


@app.get("/api/severity-levels")
def get_severity_levels():
    return {"levels": SEVERITY_LEVELS}


@app.post("/api/register")
def register_patient(body: PatientRegistration):
    """Register a new patient and run triage. Returns patient_id and full evaluation."""
    patient_id = str(uuid.uuid4())[:8].upper()
    triage_data = body.triage_data.model_dump(exclude_none=True)
    patient = {
        "patient_id": patient_id,
        "name": body.name,
        "date_of_birth": body.date_of_birth,
        **triage_data,
    }
    triage: TriageService = app.state.triage
    evaluation = triage.evaluate(patient)
    triage.add_to_queue(patient_id, patient, evaluation)
    patient_registry[patient_id] = patient
    audit_log.append({
        "timestamp": datetime.utcnow().isoformat(),
        "action": "register",
        "patient_id": patient_id,
        "severity": evaluation["severity"],
        "evaluation": evaluation,
    })
    return {
        "patient_id": patient_id,
        "patient": patient,
        "evaluation": evaluation,
    }


@app.post("/api/triage/evaluate")
def evaluate_triage_only(data: TriageInput):
    """Evaluate triage severity and explanation without adding to queue."""
    patient = data.model_dump(exclude_none=True)
    triage: TriageService = app.state.triage
    evaluation = triage.evaluate(patient)
    return {"evaluation": evaluation}


@app.get("/api/queue")
def get_queue():
    """Get current priority queue."""
    triage: TriageService = app.state.triage
    return {"queue": triage.get_queue()}


def _normalize_csv_header(h: str) -> str:
    """Normalize CSV header for mapping."""
    s = (h or "").strip().lower().replace(" ", "_")
    s = re.sub(r"[^a-z0-9_]", "", s)
    return s


def _build_csv_norm_map():
    m = {}
    pairs = [
        ("age", "age"), ("heart_rate", "heart_rate"), ("heart rate", "heart_rate"),
        ("blood_pressure", "blood_pressure"), ("blood pressure", "blood_pressure"), ("bp", "blood_pressure"),
        ("temperature", "temperature"), ("temp", "temperature"),
        ("gender", "gender"),
        ("chief_complaint", "chief_complaint"), ("chief complaint", "chief_complaint"), ("complaint", "chief_complaint"),
        ("medical_history", "medical_history"), ("medical history", "medical_history"), ("history", "medical_history"),
        ("name", "name"),
        ("date_of_birth", "date_of_birth"), ("dob", "date_of_birth"), ("date of birth", "date_of_birth"),
        ("respiratory_rate", "respiratory_rate"), ("respiratory rate", "respiratory_rate"), ("rr", "respiratory_rate"),
        ("oxygen_saturation", "oxygen_saturation"), ("oxygen saturation", "oxygen_saturation"), ("spo2", "oxygen_saturation"),
        ("glasgow_coma_scale", "glasgow_coma_scale"), ("gcs", "glasgow_coma_scale"), ("glasgow coma scale", "glasgow_coma_scale"),
        ("pain_score", "pain_score"), ("pain score", "pain_score"), ("pain", "pain_score"),
    ]
    for k, v in pairs:
        m[_normalize_csv_header(k)] = v
    return m


CSV_NORM_TO_FIELD = _build_csv_norm_map()
IGNORED_CSV_NORMS = {_normalize_csv_header("triage_level"), _normalize_csv_header("triage level")}


def _row_to_patient(row: pd.Series, col_map: dict) -> dict:
    """Convert a CSV row to patient dict for triage. col_map: csv_column_name -> our field name."""
    out = {}
    for csv_col, field in col_map.items():
        if csv_col not in row.index:
            continue
        val = row[csv_col]
        if pd.isna(val) or (isinstance(val, str) and val.strip() == ""):
            continue
        if field in ("age", "heart_rate", "blood_pressure", "respiratory_rate", "oxygen_saturation", "glasgow_coma_scale", "pain_score"):
            try:
                out[field] = int(float(val))
            except (ValueError, TypeError):
                pass
        elif field == "temperature":
            try:
                out[field] = float(val)
            except (ValueError, TypeError):
                pass
        else:
            out[field] = str(val).strip()
    return out


@app.post("/api/bulk-upload-csv")
async def upload_csv_queue(file: UploadFile = File(..., description="CSV file with patient rows")):
    """
    Upload a CSV of patients. Each row is triaged and added to the queue in CSV order.
    Queue is then sorted by severity (RED first). Required columns: age, chief_complaint
    (or 'Chief Complaint'). Other columns optional.
    """
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV file")
    try:
        contents = await file.read()
        # Handle BOM and strip column names
        if contents.startswith(b"\xef\xbb\xbf"):
            contents = contents[3:]
        df = pd.read_csv(io.BytesIO(contents), encoding="utf-8")
        df.columns = [str(c).strip() for c in df.columns]
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid CSV: {e!s}")
    if df.empty:
        raise HTTPException(status_code=400, detail="CSV has no rows")
    # Build column map: actual CSV column name -> our field name
    col_map = {}
    for c in df.columns:
        norm = _normalize_csv_header(str(c))
        if norm in IGNORED_CSV_NORMS:
            continue
        if norm in CSV_NORM_TO_FIELD:
            col_map[c] = CSV_NORM_TO_FIELD[norm]
    if not col_map:
        raise HTTPException(
            status_code=400,
            detail="CSV columns not recognized. Use headers: age, chief_complaint (or Chief Complaint), and optionally heart_rate, blood_pressure, temperature, gender, medical_history, name, date_of_birth, respiratory_rate, oxygen_saturation, glasgow_coma_scale, pain_score.",
        )
    added = []
    errors = []
    triage: TriageService = app.state.triage
    for i, row in df.iterrows():
        patient = _row_to_patient(row, col_map)
        if not patient.get("age") and not patient.get("chief_complaint"):
            errors.append({"row": int(i) + 2, "message": "Missing age and chief_complaint"})
            continue
        patient_id = str(uuid.uuid4())[:8].upper()
        evaluation = triage.evaluate(patient)
        triage.add_to_queue(patient_id, patient, evaluation)
        patient_registry[patient_id] = {**patient, "patient_id": patient_id}
        audit_log.append({
            "timestamp": datetime.utcnow().isoformat(),
            "action": "register",
            "patient_id": patient_id,
            "severity": evaluation["severity"],
            "evaluation": evaluation,
        })
        added.append({"patient_id": patient_id, "severity": evaluation["severity"]})
    return {"added": len(added), "patient_ids": [a["patient_id"] for a in added], "details": added, "errors": errors}


@app.post("/api/queue/{patient_id}/discharge")
def discharge_patient(patient_id: str = Path(..., pattern=r"^[A-Za-z0-9]{6,12}$", description="Patient ID (e.g. 8-char from registration)")):
    """Remove patient from queue (e.g. seen by doctor)."""
    triage: TriageService = app.state.triage
    if not any(q["patient_id"] == patient_id for q in triage.queue):
        raise HTTPException(status_code=404, detail="Patient not in queue")
    triage.remove_from_queue(patient_id)
    audit_log.append({
        "timestamp": datetime.utcnow().isoformat(),
        "action": "discharge",
        "patient_id": patient_id,
    })
    return {"ok": True, "patient_id": patient_id}


@app.post("/api/feedback")
def submit_feedback(body: ClinicianFeedback):
    """Clinician confirms or overrides AI decision."""
    audit_log.append({
        "timestamp": datetime.utcnow().isoformat(),
        "action": "feedback",
        "patient_id": body.patient_id,
        "agreed": body.agreed,
        "override_severity": body.override_severity,
        "notes": body.notes,
    })
    return {"ok": True}


@app.get("/api/audit")
def get_audit(limit: int = 100):
    """Last N audit entries."""
    return {"log": audit_log[-limit:]}


@app.get("/api/analytics")
def get_analytics():
    """Simple analytics: queue size by severity, total registered."""
    triage: TriageService = app.state.triage
    by_severity = {}
    for s in SEVERITY_LEVELS:
        by_severity[s] = sum(1 for q in triage.queue if q["severity"] == s)
    return {
        "queue_total": len(triage.queue),
        "by_severity": by_severity,
        "total_registered": len(patient_registry),
    }


@app.post("/api/simulate-wait")
def simulate_wait_tick():
    """Increment waiting time for all queued patients (for demo)."""
    triage: TriageService = app.state.triage
    triage.tick_waiting_times()
    return {"ok": True, "queue": triage.get_queue()}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
