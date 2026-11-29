import { useRef, useState } from 'react';
import CameraCapture, { cameraSupported } from './CameraCapture.jsx';

/** "Take photos" (live camera / phone camera) + "Upload" + thumbnails of the uploaded menu pages. */
export default function PhotoCapture({ photos, onUpload, onDelete, busy }) {
  const [camera, setCamera] = useState(false);
  const fileRef = useRef(null);
  const nativeCamRef = useRef(null);

  const takePhotos = () => (cameraSupported() ? setCamera(true) : nativeCamRef.current.click());
  const pick = (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) onUpload(files); };

  return (
    <div className="stack">
      <div className="capture-actions">
        <button type="button" className="capture-btn" onClick={takePhotos} disabled={busy}>
          <span className="capture-icon">📷</span><strong>Take photos</strong><span className="muted small">Use the camera, one shot per page</span>
        </button>
        <button type="button" className="capture-btn" onClick={() => fileRef.current.click()} disabled={busy}>
          <span className="capture-icon">🖼️</span><strong>Upload photos</strong><span className="muted small">JPG, PNG, HEIC from gallery or PC</span>
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={pick} />
      <input ref={nativeCamRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={pick} />

      {busy && <div className="alert info">Uploading…</div>}
      {photos.length > 0 && (
        <div className="photo-grid">
          {photos.map((p, i) => (
            <figure key={p.id} className="photo-thumb">
              <a href={p.file} target="_blank" rel="noreferrer"><img src={p.file} alt={`Menu page ${i + 1}`} /></a>
              <figcaption>Page {i + 1}</figcaption>
              <button type="button" className="thumb-remove" onClick={() => onDelete(p.id)} aria-label="Remove">✕</button>
            </figure>
          ))}
        </div>
      )}
      {camera && <CameraCapture onClose={() => setCamera(false)} onDone={(files) => { setCamera(false); onUpload(files); }} />}
    </div>
  );
}
