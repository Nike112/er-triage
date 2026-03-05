import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { registerPatient } from "../api";
import type { TriageInput } from "../api";

const defaultTriage: TriageInput = {
  age: undefined,
  gender: "",
  chief_complaint: "",
  heart_rate: undefined,
  blood_pressure: undefined,
  temperature: undefined,
  respiratory_rate: undefined,
  oxygen_saturation: undefined,
  glasgow_coma_scale: undefined,
  pain_score: undefined,
  medical_history: "",
};

export default function Register() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [triage, setTriage] = useState<TriageInput>(defaultTriage);
  const [result, setResult] = useState<{
    patient_id: string;
    evaluation: { severity: string; explanations: string[] };
  } | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (field: keyof TriageInput, value: string | number | undefined) => {
    setTriage((p) => ({ ...p, [field]: value === "" ? undefined : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const triageData = { ...triage };
    if (triageData.gender === "") delete triageData.gender;
    if (triageData.chief_complaint === "") delete triageData.chief_complaint;
    if (triageData.medical_history === "") delete triageData.medical_history;
    try {
      const res = await registerPatient({
        name: name || undefined,
        date_of_birth: dob || undefined,
        triage_data: triageData,
      });
      setResult({
        patient_id: res.patient_id,
        evaluation: res.evaluation,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndNew = () => {
    setResult(null);
    setTriage(defaultTriage);
    setName("");
    setDob("");
  };

  if (result) {
    return (
      <div className="register-page">
        <h1 className="page-title">Patient added</h1>
        <div className="card result-card">
          <div className="result-header">
            <span className="result-id">ID: {result.patient_id}</span>
            <span className={`severity-pill severity-${result.evaluation.severity}`}>
              {result.evaluation.severity}
            </span>
          </div>
          <h3>What we considered</h3>
          <ul className="explanations-list">
            {result.evaluation.explanations.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
          <div className="result-actions">
            <button type="button" className="btn btn-primary" onClick={() => navigate("/queue")}>
              See queue
            </button>
            <button type="button" className="btn btn-ghost" onClick={resetAndNew}>
              Add another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="register-page">
      <h1 className="page-title">New patient</h1>
      <p className="page-subtitle">Enter the details you have. We’ll suggest a priority and add them to the queue.</p>

      <form className="card register-form" onSubmit={handleSubmit}>
        <section className="form-section">
          <h2>Who</h2>
          <div className="input-group">
            <label>Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Optional"
            />
          </div>
          <div className="input-group">
            <label>Date of birth</label>
            <input
              type="text"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              placeholder="YYYY-MM-DD (optional)"
            />
          </div>
        </section>

        <section className="form-section">
          <h2>Vitals and presentation</h2>
          <div className="form-grid">
            <div className="input-group">
              <label>Age *</label>
              <input
                type="number"
                min={0}
                max={120}
                value={triage.age ?? ""}
                onChange={(e) => update("age", e.target.value ? parseInt(e.target.value, 10) : undefined)}
                placeholder="Years"
              />
            </div>
            <div className="input-group">
              <label>Gender</label>
              <select
                value={triage.gender ?? ""}
                onChange={(e) => update("gender", e.target.value)}
              >
                <option value="">—</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="input-group">
              <label>Chief complaint *</label>
              <input
                type="text"
                value={triage.chief_complaint ?? ""}
                onChange={(e) => update("chief_complaint", e.target.value)}
                placeholder="e.g. Chest pain, Shortness of breath"
              />
            </div>
            <div className="input-group">
              <label>Heart rate (bpm)</label>
              <input
                type="number"
                min={0}
                max={300}
                value={triage.heart_rate ?? ""}
                onChange={(e) => update("heart_rate", e.target.value ? parseInt(e.target.value, 10) : undefined)}
              />
            </div>
            <div className="input-group">
              <label>Blood pressure (systolic)</label>
              <input
                type="number"
                min={0}
                max={300}
                value={triage.blood_pressure ?? ""}
                onChange={(e) => update("blood_pressure", e.target.value ? parseInt(e.target.value, 10) : undefined)}
              />
            </div>
            <div className="input-group">
              <label>Temperature (°C)</label>
              <input
                type="number"
                step={0.1}
                min={30}
                max={45}
                value={triage.temperature ?? ""}
                onChange={(e) => update("temperature", e.target.value ? parseFloat(e.target.value) : undefined)}
              />
            </div>
            <div className="input-group">
              <label>Respiratory rate</label>
              <input
                type="number"
                min={0}
                max={60}
                value={triage.respiratory_rate ?? ""}
                onChange={(e) => update("respiratory_rate", e.target.value ? parseInt(e.target.value, 10) : undefined)}
              />
            </div>
            <div className="input-group">
              <label>Oxygen saturation (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={triage.oxygen_saturation ?? ""}
                onChange={(e) => update("oxygen_saturation", e.target.value ? parseInt(e.target.value, 10) : undefined)}
              />
            </div>
            <div className="input-group">
              <label>Glasgow Coma Scale (3–15)</label>
              <input
                type="number"
                min={3}
                max={15}
                value={triage.glasgow_coma_scale ?? ""}
                onChange={(e) => update("glasgow_coma_scale", e.target.value ? parseInt(e.target.value, 10) : undefined)}
              />
            </div>
            <div className="input-group">
              <label>Pain score (0–10)</label>
              <input
                type="number"
                min={0}
                max={10}
                value={triage.pain_score ?? ""}
                onChange={(e) => update("pain_score", e.target.value ? parseInt(e.target.value, 10) : undefined)}
              />
            </div>
          </div>
          <div className="input-group">
            <label>Medical history</label>
            <input
              type="text"
              value={triage.medical_history ?? ""}
              onChange={(e) => update("medical_history", e.target.value)}
              placeholder="e.g. Hypertension, Diabetes, None"
            />
          </div>
        </section>

        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Adding…" : "Add to queue"}
        </button>
      </form>
    </div>
  );
}
