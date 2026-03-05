import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getAnalytics, getQueue, uploadQueueCsv } from "../api";
import type { QueueEntry } from "../api";

export default function Dashboard() {
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [analytics, setAnalytics] = useState<{ queue_total: number; by_severity: Record<string, number> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{ added: number; errors?: { row: number; message: string }[] } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [qRes, aRes] = await Promise.all([getQueue(), getAnalytics()]);
      setQueue(qRes.queue);
      setAnalytics(aRes);
    } catch {
      setAnalytics({ queue_total: 0, by_severity: {} });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.name.toLowerCase().endsWith(".csv")) {
      setUploadResult(null);
      return;
    }
    setUploading(true);
    setUploadResult(null);
    try {
      const result = await uploadQueueCsv(file);
      setUploadResult({ added: result.added, errors: result.errors });
      await load();
    } catch (err) {
      setUploadResult({ added: 0, errors: [{ row: 0, message: err instanceof Error ? err.message : "Upload failed" }] });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  if (loading) {
    return (
      <div className="dashboard">
        <h1 className="page-title">Overview</h1>
        <p className="text-muted">Loading…</p>
      </div>
    );
  }

  const bySev = analytics?.by_severity ?? {};
  const levels = ["RED", "ORANGE", "YELLOW", "GREEN"];

  return (
    <div className="dashboard">
      <h1 className="page-title">Overview</h1>
      <p className="dashboard-subtitle">Who’s waiting and how urgent they are. Updated as new patients are added.</p>

      <div className="dashboard-cards">
        <div className="stat-card stat-total">
          <span className="stat-value">{analytics?.queue_total ?? 0}</span>
          <span className="stat-label">Waiting</span>
        </div>
        {levels.map((sev) => (
          <div key={sev} className={`stat-card severity-${sev}`}>
            <span className="stat-value">{bySev[sev] ?? 0}</span>
            <span className="stat-label">{sev}</span>
          </div>
        ))}
      </div>

      <div className="card upload-csv-card">
        <h2>Add patients from a spreadsheet</h2>
        <p className="text-muted upload-hint">
          Upload a CSV with a header row. You need at least <strong>age</strong> and <strong>chief_complaint</strong> (or “Chief Complaint”). Other columns (heart rate, blood pressure, temperature, etc.) are optional but help prioritisation.
        </p>
        <div className="upload-row">
          <input
            ref={fileInputRef}
            id="csv-file-input"
            type="file"
            accept=".csv"
            onChange={handleCsvUpload}
            disabled={uploading}
            className="file-input"
          />
          <label
            htmlFor={uploading ? undefined : "csv-file-input"}
            className="btn btn-ghost"
            style={{ marginBottom: 0, pointerEvents: uploading ? "none" : undefined }}
          >
            {uploading ? "Uploading…" : "Choose file"}
          </label>
        </div>
        {uploadResult !== null && (
          <div className="upload-result">
            {uploadResult.added > 0 && <span className="upload-added">Added {uploadResult.added} to the queue.</span>}
            {uploadResult.errors && uploadResult.errors.length > 0 && (
              <ul className="upload-errors">
                {uploadResult.errors.map((err, i) => (
                  <li key={i}>Row {err.row}: {err.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="card dashboard-queue-preview">
        <div className="card-header-row">
          <h2>Next in line (first 5)</h2>
          <Link to="/queue" className="btn btn-ghost btn-sm">See full queue →</Link>
        </div>
        {queue.length === 0 ? (
          <p className="text-muted">No one waiting yet. <Link to="/register">Add a patient</Link> or upload a CSV above.</p>
        ) : (
          <ul className="queue-preview-list">
            {queue.slice(0, 5).map((entry, i) => (
              <li key={entry.patient_id} className="queue-preview-item">
                <span className="queue-index">#{i + 1}</span>
                <span className={`severity-pill severity-${entry.severity}`}>{entry.severity}</span>
                <span className="queue-id">{entry.patient_id}</span>
                <span className="queue-complaint">
                  {(entry.patient as { chief_complaint?: string }).chief_complaint || "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="dashboard-actions">
        <Link to="/register" className="btn btn-primary">New patient</Link>
        <Link to="/queue" className="btn btn-ghost">View queue</Link>
      </div>
    </div>
  );
}
