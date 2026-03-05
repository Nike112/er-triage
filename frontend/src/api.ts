const API_BASE = "/api";

export type TriageInput = {
  age?: number;
  gender?: string;
  chief_complaint?: string;
  heart_rate?: number;
  blood_pressure?: number;
  temperature?: number;
  respiratory_rate?: number;
  oxygen_saturation?: number;
  glasgow_coma_scale?: number;
  pain_score?: number;
  medical_history?: string;
};

export type PatientRegistration = {
  name?: string;
  date_of_birth?: string;
  triage_data: TriageInput;
};

export type Evaluation = {
  severity: string;
  rules_severity: string;
  rules_reasons: string[];
  ml_severity: string;
  ml_proba: Record<string, number>;
  explanations: string[];
};

export type QueueEntry = {
  patient_id: string;
  patient: Record<string, unknown>;
  severity: string;
  evaluation: Evaluation;
  arrival_time: string;
};

export async function registerPatient(body: PatientRegistration) {
  const res = await fetch(`${API_BASE}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function evaluateTriageOnly(data: TriageInput) {
  const res = await fetch(`${API_BASE}/triage/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getQueue() {
  const res = await fetch(`${API_BASE}/queue`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function dischargePatient(patientId: string) {
  const res = await fetch(`${API_BASE}/queue/${patientId}/discharge`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function submitFeedback(patientId: string, agreed: boolean, overrideSeverity?: string, notes?: string) {
  const res = await fetch(`${API_BASE}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      patient_id: patientId,
      agreed,
      override_severity: overrideSeverity,
      notes,
    }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getAudit(limit = 100) {
  const res = await fetch(`${API_BASE}/audit?limit=${limit}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getAnalytics() {
  const res = await fetch(`${API_BASE}/analytics`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function simulateWaitTick() {
  const res = await fetch(`${API_BASE}/simulate-wait`, { method: "POST" });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export type UploadCsvResult = {
  added: number;
  patient_ids: string[];
  details?: { patient_id: string; severity: string }[];
  errors?: { row: number; message: string }[];
};

export async function uploadQueueCsv(file: File): Promise<UploadCsvResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/bulk-upload-csv`, {
    method: "POST",
    body: form,
    // Do not set Content-Type; browser sets multipart/form-data with boundary
  });
  if (!res.ok) {
    const text = await res.text();
    let msg = text;
    try {
      const j = JSON.parse(text);
      if (j.detail) msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch {
      /* use text as-is */
    }
    throw new Error(msg);
  }
  return res.json();
}
