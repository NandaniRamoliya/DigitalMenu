import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AppShell from '../../components/AppShell.jsx';
import Spinner from '../../components/Spinner.jsx';
import PhotoCapture from '../../components/PhotoCapture.jsx';
import StylePicker, { STYLES } from '../../components/StylePicker.jsx';
import MenuEditor from '../../components/MenuEditor.jsx';
import OffersEditor from '../../components/OffersEditor.jsx';
import BrandingEditor from '../../components/BrandingEditor.jsx';
import ShareCard from '../../components/ShareCard.jsx';
import PhotoAutofill from '../../components/PhotoAutofill.jsx';
import { api } from '../../lib/api.js';

const STEPS = [
  { id: 'photos', label: 'Menu photos' },
  { id: 'style', label: 'Style' },
  { id: 'extract', label: 'Generate' },
  { id: 'edit', label: 'Review & edit' },
  { id: 'publish', label: 'Publish & QR' },
];

export default function MenuProject() {
  const { id, step = 'photos' } = useParams();
  const nav = useNavigate();
  const [menu, setMenu] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get(`/api/menus/${id}`).then((d) => setMenu(d.menu)).catch((e) => setError(e.message)); }, [id]);

  if (error) return <AppShell><div className="alert error">{error}</div></AppShell>;
  if (!menu) return <AppShell><Spinner /></AppShell>;
  const go = (s) => nav(`/studio/menus/${id}/${s}`);
  const idx = STEPS.findIndex((s) => s.id === step);
  const itemCount = menu.categories.reduce((n, c) => n + c.items.length, 0);

  return (
    <AppShell
      title={menu.name}
      subtitle={<>{STYLES.find((s) => s.id === menu.template)?.name} menu · <span className={`pill ${menu.status}`}>{menu.status === 'published' ? 'Live' : 'Draft'}</span></>}
      actions={<>
        <Link to="/studio" className="btn ghost">← All menus</Link>
        <a href={`/m/${menu.slug}`} target="_blank" rel="noreferrer" className="btn">Preview ↗</a>
      </>}
    >
      <nav className="stepper">
        {STEPS.map((s, i) => (
          <button key={s.id} className={`step ${s.id === step ? 'active' : ''} ${i < idx ? 'done' : ''}`} onClick={() => go(s.id)}>
            <span className="step-num">{i < idx ? '✓' : i + 1}</span>{s.label}
          </button>
        ))}
      </nav>

      {step === 'photos' && <PhotosStep menu={menu} setMenu={setMenu} next={() => go('style')} />}
      {step === 'style' && <StyleStep menu={menu} setMenu={setMenu} next={() => go('extract')} />}
      {step === 'extract' && <ExtractStep menu={menu} setMenu={setMenu} itemCount={itemCount} next={() => go('edit')} back={() => go('photos')} />}
      {step === 'edit' && (
        <div className="stack">
          <EditTabs menu={menu} setMenu={setMenu} />
          <div className="row end"><button className="btn primary lg" onClick={() => go('publish')}>Next: publish →</button></div>
        </div>
      )}
      {step === 'publish' && <PublishStep menu={menu} setMenu={setMenu} itemCount={itemCount} onDeleted={() => nav('/studio')} />}
    </AppShell>
  );
}

function PhotosStep({ menu, setMenu, next }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const upload = async (files) => {
    setBusy(true); setError('');
    try { const d = await api.upload(`/api/menus/${menu.id}/photos`, 'photos', files); setMenu({ ...menu, photos: d.photos }); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const remove = async (pid) => {
    await api.del(`/api/menus/${menu.id}/photos/${pid}`);
    setMenu({ ...menu, photos: menu.photos.filter((p) => p.id !== pid) });
  };
  return (
    <div className="stack">
      <div className="card stack">
        <div>
          <h2>Photograph every page of the menu</h2>
          <p className="muted">Tips: good light, hold the phone parallel to the page, one page per photo, no fingers over prices.</p>
        </div>
        <PhotoCapture photos={menu.photos} onUpload={upload} onDelete={remove} busy={busy} />
        {error && <div className="alert error">{error}</div>}
      </div>
      <div className="row end"><button className="btn primary lg" disabled={!menu.photos.length} onClick={next}>Next: choose style →</button></div>
    </div>
  );
}

function StyleStep({ menu, setMenu, next }) {
  const choose = async (template) => {
    const d = await api.patch(`/api/menus/${menu.id}`, { template });
    setMenu({ ...menu, ...d.menu });
  };
  return (
    <div className="stack">
      <div className="card stack">
        <h2>How should the digital menu look?</h2>
        <p className="muted">You can switch at any time — the dishes stay the same, only the design changes.</p>
        <StylePicker value={menu.template} onChange={choose} />
        {menu.template !== 'simple' && <p className="muted small">💡 {menu.template === '3d' ? 'The 3D style looks best with a dish photo for each item, and a 360° video for signature dishes.' : 'The 2D style looks best with dish photos — you can add them in the next steps (dishes without photos get a coloured placeholder).'}</p>}
      </div>
      <div className="row end"><button className="btn primary lg" onClick={next}>Next: generate menu →</button></div>
    </div>
  );
}

function ExtractStep({ menu, setMenu, itemCount, next, back }) {
  const [engines, setEngines] = useState(null);
  const [engine, setEngine] = useState('');
  const [mode, setMode] = useState(itemCount ? 'append' : 'replace');
  const [withPhotos, setWithPhotos] = useState(menu.template !== 'simple');
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const timer = useRef(null);

  useEffect(() => {
    api.get('/api/menus/engines').then((e) => { setEngines(e); setEngine(e.default); });
    return () => clearTimeout(timer.current);
  }, []);

  const poll = (jobId) => {
    timer.current = setTimeout(async () => {
      try {
        const { job: j } = await api.get(`/api/menus/${menu.id}/extract/${jobId}`);
        setJob(j);
        if (j.status === 'running') return poll(jobId);
        if (j.status === 'done') setMenu((await api.get(`/api/menus/${menu.id}`)).menu);
      } catch (e) { setError(e.message); }
    }, 1500);
  };

  const start = async () => {
    if (mode === 'replace' && itemCount && !confirm(`Replace the existing ${itemCount} dishes with the newly read menu?`)) return;
    setError(''); setJob({ status: 'running', progress: 'Starting' });
    try { const { jobId } = await api.post(`/api/menus/${menu.id}/extract`, { engine, mode }); poll(jobId); } catch (e) { setError(e.message); setJob(null); }
  };

  if (!menu.photos.length) {
    return <div className="card empty"><p>No menu photos yet.</p><button className="btn primary" onClick={back}>Add photos</button></div>;
  }
  return (
    <div className="stack">
      <div className="card stack">
        <h2>Generate the digital menu from {menu.photos.length} photo{menu.photos.length > 1 ? 's' : ''}</h2>
        <div className="photo-strip">{menu.photos.map((p) => <img key={p.id} src={p.file} alt="" />)}</div>
        {engines && (
          <div className="engine-options">
            <label className={`engine ${engine === 'claude' ? 'on' : ''} ${engines.claude ? '' : 'disabled'}`}>
              <input type="radio" name="engine" checked={engine === 'claude'} disabled={!engines.claude} onChange={() => setEngine('claude')} />
              <div><strong>AI reading (Claude)</strong> <span className="pill soft">Recommended</span>
                <p className="muted small">Understands any layout, handwriting, sizes (Half/Full), veg marks and descriptions. {engines.claude ? '' : 'Not configured: set ANTHROPIC_API_KEY on the server.'}</p></div>
            </label>
            <label className={`engine ${engine === 'ocr' ? 'on' : ''}`}>
              <input type="radio" name="engine" checked={engine === 'ocr'} onChange={() => setEngine('ocr')} />
              <div><strong>Offline OCR</strong>
                <p className="muted small">Free, runs on your server. Works for clean printed menus with one dish per line — expect to fix a few items.</p></div>
            </label>
          </div>
        )}
        {itemCount > 0 && (
          <div className="row gap wrap small">
            <label className="row gap-sm inline"><input type="radio" checked={mode === 'append'} onChange={() => setMode('append')} /> Add to the existing {itemCount} dishes</label>
            <label className="row gap-sm inline"><input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} /> Replace existing dishes</label>
          </div>
        )}
        <label className="row gap-sm inline small">
          <input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
          Also add real food photos for every dish (recommended for 2D Classic and 3D)
        </label>
        {job?.status === 'running' && <Spinner label={`${job.progress || 'Working'}… this can take up to a minute for large menus.`} />}
        {job?.status === 'failed' && <div className="alert error">Extraction failed: {job.error}</div>}
        {job?.status === 'done' && (
          <div className="alert success">
            ✓ Found {job.summary.items} dishes in {job.summary.categories} categories.
            {job.summary.detectedName && job.summary.detectedName !== menu.name && <> Menu says “{job.summary.detectedName}”.</>}
          </div>
        )}
        {job?.status === 'done' && withPhotos && (
          <PhotoAutofill menu={menu} autoStart onDone={async () => setMenu((await api.get(`/api/menus/${menu.id}`)).menu)} />
        )}
        {error && <div className="alert error">{error}</div>}
        <div className="row gap end">
          <button className="btn" onClick={start} disabled={job?.status === 'running' || !engine}>{job ? 'Run again' : '✨ Generate menu'}</button>
          {(job?.status === 'done' || itemCount > 0) && <button className="btn primary lg" onClick={next}>Review & edit →</button>}
        </div>
      </div>
      <p className="muted small center">No photos to read? <button className="link" onClick={next}>Type the menu in manually</button>.</p>
    </div>
  );
}

export function EditTabs({ menu, setMenu }) {
  const [tab, setTab] = useState('dishes');
  return (
    <div className="stack">
      <div className="tabs">
        {[['dishes', 'Dishes & prices'], ['offers', `Offers${menu.offers.length ? ` (${menu.offers.length})` : ''}`], ['brand', 'Restaurant & branding']].map(([k, l]) => (
          <button key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'dishes' && <MenuEditor menu={menu} setMenu={setMenu} />}
      {tab === 'offers' && <OffersEditor menu={menu} setMenu={setMenu} />}
      {tab === 'brand' && <BrandingEditor menu={menu} setMenu={setMenu} />}
    </div>
  );
}

function PublishStep({ menu, setMenu, itemCount, onDeleted }) {
  const [error, setError] = useState('');
  const toggle = async () => {
    setError('');
    try { const d = await api.post(`/api/menus/${menu.id}/${menu.status === 'published' ? 'unpublish' : 'publish'}`); setMenu(d.menu); } catch (e) { setError(e.message); }
  };
  const del = async () => {
    if (prompt(`Type the restaurant name to delete this menu permanently:\n${menu.name}`) !== menu.name) return;
    await api.del(`/api/menus/${menu.id}`);
    onDeleted();
  };
  return (
    <div className="stack">
      <div className={`card publish-hero ${menu.status}`}>
        <div>
          <h2>{menu.status === 'published' ? '🎉 Your menu is live' : 'Ready to go live?'}</h2>
          <p className="muted">{menu.status === 'published'
            ? 'Anyone with the link or QR code can view it on their phone — no app needed. Changes appear instantly.'
            : `${itemCount} dishes ready. Publishing makes the link and QR code public.`}</p>
        </div>
        <button className={`btn lg ${menu.status === 'published' ? '' : 'primary'}`} onClick={toggle}>{menu.status === 'published' ? 'Unpublish' : '🚀 Publish menu'}</button>
      </div>
      {error && <div className="alert error">{error}</div>}
      <ShareCard menu={menu} />
      <OwnerAccess menu={menu} setMenu={setMenu} />
      <div className="row end"><button className="btn ghost danger sm" onClick={del}>Delete this menu</button></div>
    </div>
  );
}

function OwnerAccess({ menu, setMenu }) {
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setError(''); setMsg('');
    try {
      const d = await api.post(`/api/menus/${menu.id}/owners`, f);
      setMenu({ ...menu, owners: d.owners });
      setMsg(`Login ready: ${f.email} can now sign in at ${location.origin}/login`);
      setF({ name: '', email: '', password: '' });
    } catch (err) { setError(err.message); }
  };
  const revoke = async (u) => {
    if (!confirm(`Remove panel access for ${u.email}?`)) return;
    await api.del(`/api/menus/${menu.id}/owners/${u.id}`);
    setMenu({ ...menu, owners: menu.owners.filter((o) => o.id !== u.id) });
  };
  return (
    <div className="card stack">
      <div>
        <h3>Restaurant panel access</h3>
        <p className="muted small">Give the cafe/restaurant its own login to update dishes, prices, sold-out items and offers themselves.</p>
      </div>
      {menu.owners.map((u) => (
        <div key={u.id} className="row between small"><span>👤 {u.name || u.email} <span className="muted">{u.email}</span></span><button className="btn ghost sm danger" onClick={() => revoke(u)}>Remove</button></div>
      ))}
      <form className="grid three" onSubmit={submit}>
        <input placeholder="Owner name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input type="email" placeholder="Email *" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input type="text" placeholder="Password (min 8) *" required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <button className="btn">Create / reset login</button>
      </form>
      {msg && <div className="alert success small">{msg}</div>}
      {error && <div className="alert error small">{error}</div>}
    </div>
  );
}
