import { useEffect, useState } from "react";
import { getAnalytics, getAudit } from "../api";

type AuditEntry = {
  timestamp: string;
  action: string;
  patient_id?: string;
  severity?: string;
};

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<{
    queue_total: number;
    by_severity: Record<string, number>;
    total_registered?: number;
  } | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [aRes, logRes] = await Promise.all([getAnalytics(), getAudit(50)]);
        if (!cancelled) {
          setAnalytics(aRes);
          setAudit(logRes.log || []);
        }
      } catch {
        if (!cancelled) setAnalytics({ queue_total: 0, by_severity: {}, total_registered: 0 });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    const t = setInterval(load, 10000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  if (loading) {
    return (
      <div className="analytics-page">
        <h1 className="page-title">Stats</h1>
        <p className="text-muted">Loading…</p>
      </div>
    );
  }

  const bySev = analytics?.by_severity ?? {};
  const levels = ["RED", "ORANGE", "YELLOW", "GREEN"];

  return (
    <div className="analytics-page">
      <h1 className="page-title">Stats</h1>
      <p className="page-subtitle">How the queue breaks down by priority, and a log of recent actions.</p>

      <div className="analytics-grid">
        <div className="card">
          <h2>Queue by priority</h2>
          <div className="severity-bars">
            {levels.map((sev) => (
              <div key={sev} className="severity-bar-row">
                <span className="severity-bar-label">{sev}</span>
                <div className="severity-bar-track">
                  <div
                    className={`severity-bar-fill severity-${sev}`}
                    style={{
                      width: `${Math.min(100, ((bySev[sev] ?? 0) / Math.max(1, analytics?.queue_total ?? 1)) * 100)}%`,
                    }}
                  />
                </div>
                <span className="severity-bar-value">{bySev[sev] ?? 0}</span>
              </div>
            ))}
          </div>
          <p className="text-muted mt">Total waiting: {analytics?.queue_total ?? 0}</p>
        </div>

        <div className="card">
          <h2>Summary</h2>
          <ul className="summary-list">
            <li>Waiting now: <strong>{analytics?.queue_total ?? 0}</strong></li>
            <li>Added this session: <strong>{analytics?.total_registered ?? 0}</strong></li>
          </ul>
        </div>
      </div>

      <div className="card audit-card">
        <h2>Recent audit log</h2>
        {audit.length === 0 ? (
          <p className="text-muted">Nothing logged yet.</p>
        ) : (
          <ul className="audit-list">
            {[...audit].reverse().map((entry, i) => (
              <li key={i} className="audit-entry">
                <span className="audit-time">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                <span className="audit-action">{entry.action}</span>
                {entry.patient_id && <code className="mono">{entry.patient_id}</code>}
                {entry.severity && (
                  <span className={`severity-pill severity-${entry.severity}`}>{entry.severity}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
