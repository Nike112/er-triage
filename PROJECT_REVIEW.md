# ER Triage System — What to Do, Inputs/Outputs & Project Review Guide

## What to do now

### 1. Run the system (two terminals)

**Terminal 1 — Backend**
```bash
cd AI--Powered-Triage-System-main/backend
source .venv/bin/activate
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```
Wait until you see: `Uvicorn running on http://127.0.0.1:8000`

**Terminal 2 — Frontend**
```bash
cd AI--Powered-Triage-System-main/frontend
npx vite
```
Then open **http://localhost:5173** in your browser.

### 2. Try the main flows

1. **Upload CSV to build queue** — On the **Dashboard**, use **Upload CSV to build queue**: choose a `.csv` file with headers. Each row is triaged and added to the queue (sorted by severity). Required columns: **age**, **chief_complaint** (or "Chief Complaint"). Optional: heart_rate, blood_pressure, temperature, gender, medical_history. You can use `patient_data.csv` (ignore the `triage_level` column; the system recomputes it).
2. **Register a patient** (Register Patient → fill form → Submit) → see severity + explanations.
3. **View Live Queue** → see the priority list; use Feedback or Discharge.
4. **Dashboard** → see counts by severity and top of queue.
5. **Analytics** → see distribution and audit log.

---

## Inputs (what you enter)

| Input | Required | Example | Notes |
|-------|----------|---------|--------|
| **Name** | No | "Jane Doe" | Optional identifier |
| **Date of birth** | No | "1985-03-12" | Optional |
| **Age** | Yes* | 45 | Years; used by rules and ML |
| **Gender** | No | Male / Female / Other | Used by ML |
| **Chief complaint** | Yes* | "Chest pain", "Shortness of breath" | Drives rules (symptoms) |
| **Heart rate** | No | 110 | bpm; &gt;120 or &lt;50 → critical |
| **Blood pressure** | No | 95 | Systolic mmHg; &lt;90 or &gt;180 → critical |
| **Temperature** | No | 38.5 | °C; &gt;39 or &lt;35 → elevated priority |
| **Respiratory rate** | No | 22 | /min; abnormal → elevated |
| **Oxygen saturation** | No | 88 | %; &lt;90 → critical |
| **Glasgow Coma Scale** | No | 12 | 3–15; &lt;13 → critical |
| **Pain score** | No | 7 | 0–10 |
| **Medical history** | No | "Diabetes, Hypertension" | Used by ML |

\*At least **Age** and **Chief complaint** should be filled for a meaningful result. Other vitals improve accuracy.

---

## Outputs (what you get)

- **Severity level**: one of **RED** (most urgent) → **ORANGE** → **YELLOW** → **GREEN** (least urgent).
- **Explanations**: short text reasons, e.g.  
  - "High-priority symptom reported (e.g. chest pain, shortness of breath)"  
  - "Low oxygen saturation (critical)"  
  - "Abnormal blood pressure (shock/crisis range)"  
  - "Stable vitals and no high-risk symptoms"
- **Patient ID**: e.g. `A3F2B1C9` — used in queue and feedback.
- **Queue**: ordered list (RED first, then ORANGE, YELLOW, GREEN) for who to see next.

---

## Example scenarios (for demos and project review)

### Example 1: Critical — RED (life-threatening)

**Inputs:**
- Age: 62  
- Chief complaint: **Chest pain**  
- Heart rate: 115  
- Blood pressure: 85  
- Oxygen saturation: 88  

**Expected output:**
- **Severity: RED**
- **Explanations (examples):**  
  - "High-priority symptom reported (e.g. chest pain, shortness of breath)"  
  - "Low oxygen saturation (critical)"  
  - "Abnormal blood pressure (shock/crisis range)"

**Why:** Chest pain + low BP + low SpO₂ trigger rules → RED.

---

### Example 2: Elevated — ORANGE

**Inputs:**
- Age: 55  
- Chief complaint: **Abdominal pain**  
- Heart rate: 100  
- Blood pressure: 130  
- Temperature: 38.8  

**Expected output:**
- **Severity: ORANGE** (or YELLOW depending on ML)
- **Explanations (examples):**  
  - "Medium-priority symptom reported"  
  - "High fever or hypothermia"  
  - "Elevated or low heart rate"

---

### Example 3: Lower urgency — YELLOW / GREEN

**Inputs:**
- Age: 28  
- Chief complaint: **Headache**  
- Heart rate: 78  
- Blood pressure: 118  
- Temperature: 36.8  

**Expected output:**
- **Severity: YELLOW** or **GREEN**
- **Explanations (examples):**  
  - "Stable vitals and no high-risk symptoms"  
  - (Maybe) "Model weight: …" (ML factors)

---

### Example 4: Neurological emergency — RED

**Inputs:**
- Age: 70  
- Chief complaint: **Confusion, weakness**  
- Glasgow Coma Scale: **10**  
- Blood pressure: 160  

**Expected output:**
- **Severity: RED**
- **Explanations (examples):**  
  - "Low Glasgow Coma Scale (neurological emergency)"  
  - "Age risk factor (65+)"

---

## How to present this as a project review

### 1. One-line pitch (30 seconds)

*“This is an AI-assisted ER triage system: nurses enter patient vitals and chief complaint, and the system assigns a severity level (RED to GREEN), explains why, and maintains a live priority queue so the most urgent patients are seen first. It combines clinical safety rules with a machine learning model trained on historical triage data.”*

### 2. Problem & solution (1 minute)

- **Problem:** In busy ERs, triage errors and long waits can harm the sickest patients.  
- **Solution:** A decision-support tool that:  
  - Applies hard clinical rules (e.g. low oxygen, low BP, low GCS) so critical cases are never downgraded.  
  - Uses ML to refine priority from historical data.  
  - Explains each decision so clinicians can trust and override when needed.  
  - Keeps a dynamic queue and audit trail.

### 3. Technical overview (1–2 minutes)

- **Backend:** Python, FastAPI; rules engine + Random Forest trained on `patient_data.csv`; severity and explanations returned via REST API.  
- **Frontend:** React + TypeScript + Vite; dark clinical-style UI; Dashboard, Register, Live Queue, Analytics.  
- **Data flow:** Form → API → rules + ML → severity + explanations → queue and audit log.

### 4. Live demo script (3–5 minutes)

1. **Dashboard**  
   - “This is the ER overview: total in queue and breakdown by RED / ORANGE / YELLOW / GREEN.”

2. **Register a critical patient**  
   - Go to **Register Patient**.  
   - Use **Example 1** (chest pain, low BP, low SpO₂).  
   - Submit.  
   - “We get RED and clear explanations: chest pain, low oxygen, low blood pressure.”

3. **Register a stable patient**  
   - “Register another” → use **Example 3** (headache, normal vitals).  
   - “This one is YELLOW or GREEN with ‘Stable vitals’.”

4. **Live Queue**  
   - Open **Live Queue**.  
   - “RED appears above others. We can add clinician feedback or discharge when seen.”

5. **Analytics**  
   - “Analytics shows queue by severity and a simple audit log of actions.”

### 5. What to emphasize

- **Safety:** Rules run first; life-threatening patterns (e.g. O₂ &lt; 90%, GCS &lt; 13) always get RED.  
- **Explainability:** Every priority comes with short text reasons.  
- **Human in the loop:** Clinicians can agree, override, or add notes; feedback is logged.  
- **Full stack:** Single app from UI to API to ML and data.  
- **Extensible:** More rules, more features (e.g. deterioration alerts), or a real DB can be added later.

### 6. Possible questions & answers

- **“Does this replace the doctor?”**  
  No. It’s decision support only. The clinician makes the final call and can override.

- **“What data is the ML trained on?”**  
  `patient_data.csv`: age, vitals, gender, chief complaint, medical history, triage level. You can add more data to improve the model.

- **“How do you explain the ML part?”**  
  We use rule-based reasons plus feature importance from the Random Forest (which inputs mattered most).

- **“Is patient data stored?”**  
  In this demo it’s in memory. For production you’d use a database and proper access control.

---

## Quick reference: inputs → outputs

| You provide | System returns |
|-------------|----------------|
| Patient details + vitals + chief complaint | Severity (RED/ORANGE/YELLOW/GREEN) |
| Same as above (on Register) | Patient ID + placement in Live Queue |
| View Queue | Sorted list with severity and short “why” |
| Feedback / Discharge | Updated queue + audit log entry |
| Analytics | Counts by severity + recent audit log |

Use the **example scenarios** above as your standard demo inputs and expected answers when presenting the project.
