import { useEffect, useRef, useState } from 'react';
import { createDishScene, webglAvailable } from '../lib/plateScene.js';

/**
 * 360° dish viewer. Picks the best available source:
 *  1. item.model  -> real 3D model (orbit, zoom)
 *  2. item.frames -> photo-spin: drag left/right through photos taken around the dish
 *  3. item.image  -> dish photo on a 3D plate (orbit)
 */
export default function Dish360Viewer({ item, className = '' }) {
  const mode = item.model ? 'model' : item.frames?.length > 1 ? 'spin' : item.image ? 'plate' : 'none';
  if (mode === 'spin') return <SpinViewer frames={item.frames} className={className} />;
  if (mode === 'none') return <div className={`viewer-box empty ${className}`}>🍽️</div>;
  return <SceneViewer item={item} mode={mode} className={className} />;
}

function SceneViewer({ item, mode, className }) {
  const ref = useRef(null);
  const [ok] = useState(webglAvailable);
  useEffect(() => {
    if (!ok || !ref.current) return undefined;
    return createDishScene(ref.current, { image: item.image, model: mode === 'model' ? item.model : null });
  }, [ok, item.image, item.model, mode]);
  if (!ok) return <div className={`viewer-box ${className}`}><img src={item.image} alt={item.name} className="viewer-fallback" /></div>;
  return (
    <div className={`viewer-box ${className}`}>
      <div ref={ref} className="viewer-canvas" />
      <span className="viewer-hint">{mode === 'model' ? '3D model' : '3D view'} · drag to rotate · pinch to zoom</span>
    </div>
  );
}

function SpinViewer({ frames, className }) {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [auto, setAuto] = useState(true);
  const drag = useRef(null);

  useEffect(() => {
    let n = 0;
    frames.forEach((src) => { const img = new Image(); img.onload = img.onerror = () => setLoaded(++n); img.src = src; });
  }, [frames]);

  useEffect(() => {
    if (!auto || loaded < frames.length) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % frames.length), 110);
    return () => clearInterval(t);
  }, [auto, loaded, frames.length]);

  const onDown = (e) => { setAuto(false); drag.current = { x: e.clientX, start: index }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onMove = (e) => {
    if (!drag.current) return;
    const step = Math.max(4, e.currentTarget.clientWidth / frames.length / 1.2);
    const delta = Math.round((e.clientX - drag.current.x) / step);
    setIndex((((drag.current.start - delta) % frames.length) + frames.length) % frames.length);
  };
  const onUp = () => { drag.current = null; };

  return (
    <div className={`viewer-box spin ${className}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <img src={frames[index]} alt="" draggable={false} />
      {loaded < frames.length && <div className="viewer-loading">Loading 360° · {Math.round((loaded / frames.length) * 100)}%</div>}
      <span className="viewer-hint">↔ drag to spin 360°{!auto && <button className="link light" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setAuto(true); }}>· auto-rotate</button>}</span>
    </div>
  );
}
