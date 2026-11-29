import { useEffect, useRef, useState } from 'react';

export const cameraSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

/**
 * Full-screen live camera. Click the shutter as many times as needed (one shot per menu page),
 * then "Use photos" hands back File objects.
 */
export default function CameraCapture({ onDone, onClose, title = 'Photograph the menu', hint = 'One page per photo. Fill the frame, avoid glare.' }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [shots, setShots] = useState([]);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
      audio: false,
    }).then((stream) => {
      if (cancelled) return stream.getTracks().forEach((t) => t.stop());
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
    }).catch((e) => setError(e.name === 'NotAllowedError' ? 'Camera permission was denied.' : `Camera unavailable: ${e.message}`));
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      shots.forEach((s) => URL.revokeObjectURL(s.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const snap = () => {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    setFlash(true); setTimeout(() => setFlash(false), 150);
    c.toBlob((blob) => {
      const file = new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
      setShots((s) => [...s, { file, url: URL.createObjectURL(blob) }]);
    }, 'image/jpeg', 0.92);
  };

  return (
    <div className="camera">
      <div className="camera-top">
        <button className="btn ghost light sm" onClick={onClose}>✕ Cancel</button>
        <div className="camera-title"><strong>{title}</strong><span>{hint}</span></div>
        <button className="btn primary sm" disabled={!shots.length} onClick={() => onDone(shots.map((s) => s.file))}>Use {shots.length || ''} photo{shots.length === 1 ? '' : 's'}</button>
      </div>
      <div className="camera-view">
        {error ? <div className="alert error">{error}</div> : <video ref={videoRef} autoPlay playsInline muted />}
        <div className="camera-guide" />
        {flash && <div className="camera-flash" />}
      </div>
      <div className="camera-bottom">
        <div className="camera-shots">
          {shots.map((s, i) => (
            <div key={s.url} className="camera-shot">
              <img src={s.url} alt="" />
              <button onClick={() => setShots(shots.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
            </div>
          ))}
        </div>
        <button className="shutter" onClick={snap} disabled={!!error} aria-label="Take photo" />
      </div>
    </div>
  );
}
