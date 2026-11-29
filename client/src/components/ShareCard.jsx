import { useState } from 'react';

/** Public link + QR code with download / print options. */
export default function ShareCard({ menu }) {
  const [copied, setCopied] = useState(false);
  const qr = `/api/public/menus/${menu.slug}/qr`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(menu.url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };
  const share = () => navigator.share?.({ title: `${menu.name} menu`, url: menu.url });
  const print = () => {
    const w = window.open('', '_blank');
    w.document.write(`<!doctype html><title>${menu.name} QR</title><style>body{font-family:Inter,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
      .tent{border:2px dashed #ccc;border-radius:24px;padding:40px 48px;text-align:center;width:360px}h1{margin:0 0 4px;font-size:28px}p{color:#555;margin:0 0 20px}img{width:300px;height:300px}small{display:block;margin-top:14px;color:#777;word-break:break-all}</style>
      <div class="tent"><h1>${menu.name}</h1><p>Scan to view our menu</p><img src="${qr}.png?size=900" onload="setTimeout(()=>print(),200)"><small>${menu.url}</small></div>`);
    w.document.close();
  };

  return (
    <div className="share-card card">
      <img className="share-qr" src={`${qr}.png?size=600`} alt="Menu QR code" />
      <div className="stack grow">
        <div>
          <span className="label">Menu link</span>
          <div className="link-box"><a href={menu.url} target="_blank" rel="noreferrer">{menu.url}</a></div>
        </div>
        <div className="row gap-sm wrap">
          <button className="btn" onClick={copy}>{copied ? '✓ Copied' : 'Copy link'}</button>
          {navigator.share && <button className="btn" onClick={share}>Share…</button>}
          <a className="btn" href={menu.url} target="_blank" rel="noreferrer">Open menu ↗</a>
        </div>
        <div className="row gap-sm wrap">
          <a className="btn ghost" href={`${qr}.png?size=2048&download=1`}>Download QR (PNG)</a>
          <a className="btn ghost" href={`${qr}.svg?download=1`}>Download QR (SVG, for print)</a>
          <button className="btn ghost" onClick={print}>Print table card</button>
        </div>
        {/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(menu.url) && (
          <div className="alert info small">
            This link uses <b>localhost</b>, which only works on this computer — a phone scanning the QR can't open it.
            To test on your phone (same Wi-Fi), open the studio using the <b>Network</b> address printed by <code>npm run dev</code>
            (e.g. http://192.168.1.5:5173). For real customers, set <code>PUBLIC_BASE_URL</code> to your domain.
          </div>
        )}
        {menu.status !== 'published' && <div className="alert warn small">This menu is a draft — the link only works for your team until it is published.</div>}
      </div>
    </div>
  );
}
