import { useEffect, useState } from "react";
import { getQueue, dischargePatient, submitFeedback } from "../api";
import type { QueueEntry } from "../api";

export default function QueuePage() {
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedbackModal, setFeedbackModal] = useState<QueueEntry | null>(null);
  const [overrideSev, setOverrideSev] = useState("");
  const [notes, setNotes] = useState("");

  const load = async () => {
    try {
      const res = await getQueue();
      setQueue(res.queue);
    } catch {
      setQueue([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  const handleDischarge = async (patientId: string) => {
    if (!confirm("Remove this patient from the queue?")) return;
    try {
      await dischargePatient(patientId);
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    }
  };

  const submitFeedbackFor = async (agreed: boolean) => {
    if (!feedbackModal) return;
    try {
      await submitFeedback(
        feedbackModal.patient_id,
        agreed,
        overrideSev || undefined,
        notes || undefined
      );
      setFeedbackModal(null);
      setOverrideSev("");
      setNotes("");
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    }
  };

  if (loading) {
    return (
      <div className="queue-page">
        <h1 className="page-title">Queue</h1>
        <p className="text-muted">Loading…</p>
      </div>
    );
  }

  return (
    <div className="queue-page">
      <h1 className="page-title">Queue</h1>
      <p className="page-subtitle">Ordered by priority (most urgent first). Use Feedback to agree or change the suggested level; Discharge when they’ve been seen.</p>

      <div className="card queue-card">
        {queue.length === 0 ? (
          <p className="text-muted">No one in the queue right now.</p>
        ) : (
          <div className="queue-table-wrap">
            <table className="queue-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>ID</th>
                  <th>Severity</th>
                  <th>Chief complaint</th>
                  <th>Vitals</th>
                  <th>Why</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((entry, i) => (
                  <tr key={entry.patient_id}>
                    <td>{i + 1}</td>
                    <td><code className="mono">{entry.patient_id}</code></td>
                    <td>
                      <span className={`severity-pill severity-${entry.severity}`}>
                        {entry.severity}
                      </span>
                    </td>
                    <td>{(entry.patient as { chief_complaint?: string }).chief_complaint || "—"}</td>
                    <td className="vitals-cell">
                      HR: {(entry.patient as { heart_rate?: number }).heart_rate ?? "—"} |
                      BP: {(entry.patient as { blood_pressure?: number }).blood_pressure ?? "—"} |
                      SpO2: {(entry.patient as { oxygen_saturation?: number }).oxygen_saturation ?? "—"}
                    </td>
                    <td className="explanations-cell">
                      {entry.evaluation.explanations.slice(0, 2).join(" • ")}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setFeedbackModal(entry)}
                      >
                        Feedback
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDischarge(entry.patient_id)}
                      >
                        Discharge
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {feedbackModal && (
        <div className="modal-overlay" onClick={() => setFeedbackModal(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()}>
            <h2>Your feedback</h2>
            <p>Patient <code>{feedbackModal.patient_id}</code> — suggested level: <span className={`severity-pill severity-${feedbackModal.severity}`}>{feedbackModal.severity}</span></p>
            <div className="input-group">
              <label>Override severity (optional)</label>
              <select value={overrideSev} onChange={(e) => setOverrideSev(e.target.value)}>
                <option value="">— Keep AI —</option>
                <option value="RED">RED</option>
                <option value="ORANGE">ORANGE</option>
                <option value="YELLOW">YELLOW</option>
                <option value="GREEN">GREEN</option>
              </select>
            </div>
            <div className="input-group">
              <label>Notes</label>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-primary" onClick={() => submitFeedbackFor(true)}>
                Agree
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => submitFeedbackFor(false)}>
                Disagree
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setFeedbackModal(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
