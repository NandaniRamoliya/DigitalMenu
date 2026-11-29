import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

/** One click: give every dish without a photo a real food photo. Shows progress while it runs. */
export default function PhotoAutofill({ menu, onDone, autoStart = false }) {
  const missing = menu.categories.reduce((n, c) => n + c.items.filter((i) => !i.image).length, 0);
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const timer = useRef(null);
  const started = useRef(false);

  const poll = () => {
    timer.current = setTimeout(async () => {
      try {
        const { job: j } = await api.get(`/api/menus/${menu.id}/autofill-photos`);
        setJob(j);
        if (j?.status === 'running') poll(); else onDone?.();
      } catch (e) { setError(e.message); }
    }, 1500);
  };
  const start = async () => {
    setError('');
    try { const { job: j } = await api.post(`/api/menus/${menu.id}/autofill-photos`); setJob(j); poll(); } catch (e) { setError(e.message); }
  };

  useEffect(() => {
    // Resume showing progress if a job is already running (e.g. after a page refresh).
    api.get(`/api/menus/${menu.id}/autofill-photos`).then(({ job: j }) => { if (j?.status === 'running') { setJob(j); poll(); } }).catch(() => {});
    return () => clearTimeout(timer.current);
  }, [menu.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (autoStart && missing > 0 && !started.current) { started.current = true; start(); }
  }, [autoStart, missing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (job?.status === 'running') {
    const pct = job.total ? Math.round((job.done / job.total) * 100) : 0;
    return (
      <div className="autofill card">
        <div className="row between small"><strong>Finding real food photos… {job.done}/{job.total}</strong><span className="muted">{job.filled} added</span></div>
        <div className="progress"><span style={{ width: `${pct}%` }} /></div>
      </div>
    );
  }
  if (!missing && !job) return null;
  return (
    <div className="autofill card row between wrap gap">
      <div className="small">
        {job?.status === 'done'
          ? <>✓ Added {job.filled} real photos.{job.missed.length > 0 && <span className="muted"> No good match for: {job.missed.slice(0, 6).join(', ')}{job.missed.length > 6 ? '…' : ''} — use “Find real photo” or upload.</span>}</>
          : <><strong>{missing} {missing === 1 ? 'dish has' : 'dishes have'} no photo.</strong> <span className="muted">Photos make the 2D and 3D menus look real and appetising.</span></>}
        {error && <div className="alert error small">{error}</div>}
      </div>
      {missing > 0 && <button className="btn primary sm" onClick={start}>✨ Auto-fill real photos</button>}
    </div>
  );
}
