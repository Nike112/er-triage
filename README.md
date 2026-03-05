# ER Triage — AI-Assisted Patient Prioritisation

Web app for emergency room triage: rules-based safety checks, ML severity prediction, explainable reasoning, and a live priority queue. Supports single-patient registration and CSV bulk upload.

---

## What you need (dependencies)

### System

- **Python 3.9+** (3.10+ recommended)
- **Node.js 18+** and **npm**

### Backend (Python)

| Package | Purpose |
|--------|---------|
| fastapi | API server |
| uvicorn | ASGI server |
| python-multipart | File upload (CSV) |
| pydantic | Request/response models |
| pandas | Data handling & CSV |
| numpy | Numerics |
| scikit-learn | ML model (Random Forest) |

### Frontend (Node)

| Package | Purpose |
|--------|---------|
| react, react-dom | UI |
| react-router-dom | Routing |
| vite | Build and dev server |
| typescript | Type checking |
| @vitejs/plugin-react | React + Vite |

---

## Ports (important for another system)

| Service | URL | Port |
|--------|-----|------|
| **Backend API** | http://127.0.0.1:8000 | **8000** |
| **Frontend (dev)** | http://localhost:5173 | **5173** |

The frontend proxies `/api` to the backend. Backend **must** run on **8000** for the default Vite proxy to work.

---

## Run on a new machine (clone → run)

### 1. Clone and go into the project

```bash
git clone <your-repo-url>
cd AI--Powered-Triage-System-main
```

### 2. Backend (Terminal 1)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Leave this running. You should see: `Uvicorn running on http://127.0.0.1:8000`.

**Backend dependencies (from `backend/requirements.txt`):**

```
fastapi>=0.109.0
uvicorn>=0.27.0
python-multipart>=0.0.6
pydantic>=2.0
pandas>=2.0
numpy>=1.24
scikit-learn>=1.3
```

### 3. Frontend (Terminal 2)

Open a **new** terminal:

```bash
cd frontend
npm install
npm run dev
```

Then open **http://localhost:5173** in your browser.

**Frontend:** All dependencies are in `frontend/package.json`; `npm install` installs them.

### 4. Optional: sample data

- `patient_data.csv` at project root is used to **train** the ML model (loaded on first API use).
- `sample_patients.csv` / `patients.csv` are example CSVs you can **upload** via the UI (Dashboard → “Add patients from a spreadsheet”).

---

## Project layout

```
AI--Powered-Triage-System-main/
├── backend/
│   ├── main.py           # FastAPI app, routes
│   ├── triage_service.py # Rules + ML + queue
│   ├── requirements.txt  # Python deps
│   └── .venv/            # (create locally, ignored by git)
├── frontend/
│   ├── src/
│   │   ├── App.tsx, main.tsx, index.css, App.css
│   │   ├── api.ts        # API client
│   │   └── pages/        # Dashboard, Register, Queue, Analytics
│   ├── index.html
│   ├── package.json      # Node deps
│   └── vite.config.ts    # Dev server + proxy to :8000
├── patient_data.csv      # Training data for ML
├── sample_patients.csv   # Example CSV for upload
├── README.md             # This file
├── PROJECT_REVIEW.md     # Demo and presentation notes
└── .gitignore
```

---

## API endpoints (reference)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/register` | Register one patient, triage, add to queue |
| POST | `/api/triage/evaluate` | Evaluate severity only (no queue) |
| GET | `/api/queue` | Get priority queue |
| POST | `/api/bulk-upload-csv` | Upload CSV to add many patients to queue |
| POST | `/api/queue/{id}/discharge` | Remove patient from queue |
| POST | `/api/feedback` | Clinician feedback (agree/override) |
| GET | `/api/audit` | Recent audit log |
| GET | `/api/analytics` | Queue totals by severity |

---

## If something doesn’t work on another system

1. **Backend won’t start**
   - Use a venv: `python3 -m venv .venv` then `source .venv/bin/activate` (or Windows equivalent).
   - Install deps: `pip install -r backend/requirements.txt`.
   - Port 8000 free: e.g. `lsof -i :8000` (macOS/Linux) and kill the process if needed.

2. **Frontend can’t reach API**
   - Backend must be on **port 8000** (Vite proxy in `frontend/vite.config.ts` points to `http://127.0.0.1:8000`).
   - If you run backend on another port, change `target` in `frontend/vite.config.ts` to that port.

3. **CSV upload fails**
   - Backend needs `python-multipart` (in `requirements.txt`). Reinstall: `pip install -r backend/requirements.txt`.

4. **“Patient data not found”**
   - Ensure `patient_data.csv` exists in the **project root** (same folder as `backend/` and `frontend/`).

---

---

## Push to GitHub

The repo is already initialised with an initial commit. To push to GitHub:

1. **Create a new repository** on GitHub (do not add a README or .gitignore).

2. **Add the remote and push** (replace `YOUR_USERNAME` and `YOUR_REPO` with your GitHub username and repo name):

```bash
cd AI--Powered-Triage-System-main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git branch -M main
git push -u origin main
```

Or with SSH:

```bash
git remote add origin git@github.com:YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

---

## License

Use as per your project terms.
