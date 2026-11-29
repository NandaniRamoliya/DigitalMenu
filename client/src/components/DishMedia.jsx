import { lazy, Suspense, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { videoToFrames } from '../lib/videoFrames.js';
import PhotoFinder from './PhotoFinder.jsx';

const Dish360Viewer = lazy(() => import('./Dish360Viewer.jsx'));

/** Photo / 360° / 3D-model uploads for one dish. */
export default function DishMedia({ menuId, item, onItem, show360 }) {
  const base = `/api/menus/${menuId}/items/${item.id}`;
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(false);
  const [finder, setFinder] = useState(false);
  const refs = { image: useRef(), frames: useRef(), video: useRef(), model: useRef() };

  const run = async (label, fn) => {
    setBusy(label); setError('');
    try { const d = await fn(); if (d?.item) onItem(d.item); } catch (e) { setError(e.message); } finally { setBusy(''); }
  };
  const onPick = (kind) => async (e) => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    if (kind === 'image') return run('Uploading photo…', () => api.upload(`${base}/image`, 'image', files[0]));
    if (kind === 'model') return run('Uploading 3D model…', () => api.upload(`${base}/model`, 'model', files[0]));
    if (kind === 'frames') {
      files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      return run('Uploading 360° photos…', () => api.upload(`${base}/frames`, 'frames', files));
    }
    if (kind === 'video') {
      return run('Extracting frames from video…', async () => {
        const frames = await videoToFrames(files[0], 36, 1000, (p) => setBusy(`Extracting frames… ${Math.round(p * 100)}%`));
        setBusy('Uploading 360° frames…');
        return api.upload(`${base}/frames`, 'frames', frames);
      });
    }
  };

  return (
    <div className="dish-media">
      <div className="media-slot">
        <div className="media-thumb" style={item.image ? { backgroundImage: `url(${item.image})` } : undefined}>{!item.image && '🍽️'}</div>
        <div className="stack-sm">
          <strong className="small">Dish photo</strong>
          <div className="row gap-sm wrap">
            <button type="button" className="btn sm" onClick={() => refs.image.current.click()}>{item.image ? 'Upload new' : 'Upload photo'}</button>
            <button type="button" className="btn sm" onClick={() => setFinder(true)}>🔎 Find real photo</button>
            {item.image && <button type="button" className="btn sm ghost" onClick={() => run('', () => api.del(`${base}/image`))}>Remove</button>}
          </div>
          {item.imageCredit && <span className="muted xsmall">{item.imageCredit}</span>}
        </div>
        <input ref={refs.image} type="file" accept="image/*" hidden onChange={onPick('image')} />
      </div>

      {show360 && (
        <div className="media-360">
          <strong className="small">360° view</strong>
          <p className="muted xsmall">
            Best: record a 5–10 s video circling the dish (or turn the plate on a lazy susan) — we cut it into 36 frames.
            Or upload 12–72 photos taken around the dish, or a <code>.glb</code> 3D model. Without these, the dish photo is shown on a 3D plate.
          </p>
          <div className="row gap-sm wrap">
            <button type="button" className="btn sm" onClick={() => refs.video.current.click()}>🎥 From video</button>
            <button type="button" className="btn sm" onClick={() => refs.frames.current.click()}>📸 From photos</button>
            <button type="button" className="btn sm" onClick={() => refs.model.current.click()}>🧊 3D model</button>
            {(item.frames.length > 0 || item.model || item.image) && <button type="button" className="btn sm ghost" onClick={() => setPreview(true)}>Preview</button>}
          </div>
          <div className="row gap-sm wrap xsmall">
            {item.frames.length > 0 && <span className="pill soft">{item.frames.length} frames <button type="button" className="link" onClick={() => run('', () => api.del(`${base}/frames`))}>remove</button></span>}
            {item.model && <span className="pill soft">3D model <button type="button" className="link" onClick={() => run('', () => api.del(`${base}/model`))}>remove</button></span>}
          </div>
          <input ref={refs.video} type="file" accept="video/*" capture="environment" hidden onChange={onPick('video')} />
          <input ref={refs.frames} type="file" accept="image/*" multiple hidden onChange={onPick('frames')} />
          <input ref={refs.model} type="file" accept=".glb,model/gltf-binary" hidden onChange={onPick('model')} />
        </div>
      )}
      {busy && <div className="alert info small">{busy}</div>}
      {error && <div className="alert error small">{error}</div>}
      {finder && <PhotoFinder menuId={menuId} item={item} onItem={onItem} onClose={() => setFinder(false)} />}
      {preview && (
        <div className="modal-backdrop" onClick={() => setPreview(false)}>
          <div className="modal dark" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setPreview(false)}>✕</button>
            <Suspense fallback={<div className="viewer-box" />}><Dish360Viewer item={item} /></Suspense>
          </div>
        </div>
      )}
    </div>
  );
}
