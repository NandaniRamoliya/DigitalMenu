import { useEffect, useRef, useState } from 'react';
import Dish360Viewer from '../components/Dish360Viewer.jsx';
import { createDishScene, webglAvailable } from '../lib/plateScene.js';
import { Contact, DietDot, DietToggle, OffersStrip, PoweredBy, Price, TagBadges, placeholderStyle, scrollToCat, useMenuFilter } from '../components/MenuBits.jsx';

/** Style 3 — 3D full: immersive dark menu, 3D hero plate, tilting cards, 360° dish viewer. */
export default function Menu3D({ menu }) {
  const { query, setQuery, diet, setDiet, offers, categories, hasDiet } = useMenuFilter(menu);
  const [open, setOpen] = useState(null);
  const all = menu.categories.flatMap((c) => c.items);
  const featured = all.find((i) => i.model) || all.find((i) => i.frames.length) || all.find((i) => i.tags.includes('bestseller') && i.image) || all.find((i) => i.image);

  useEffect(() => {
    document.body.classList.add('dark-body');
    return () => document.body.classList.remove('dark-body');
  }, []);

  return (
    <div className="t-3d">
      <header className="d3-hero">
        <HeroScene item={featured} />
        <div className="d3-hero-text">
          {menu.logo && <img src={menu.logo} alt="" className="d3-logo" />}
          <h1>{menu.name}</h1>
          {menu.tagline && <p>{menu.tagline}</p>}
          {featured && <button className="d3-feature" onClick={() => setOpen(featured)}>Featured · {featured.name} → view in 360°</button>}
          <Contact menu={menu} />
        </div>
      </header>

      <OffersStrip offers={offers} currency={menu.currency} className="d3-offers" />

      <div className="d3-sticky">
        <div className="d3-tools">
          <input className="d3-search" placeholder="Search the menu" value={query} onChange={(e) => setQuery(e.target.value)} />
          {hasDiet && <DietToggle diet={diet} setDiet={setDiet} />}
        </div>
        <nav className="d3-chips">{categories.map((c) => <button key={c.id} onClick={() => scrollToCat(c.id)}>{c.name}</button>)}</nav>
      </div>

      <main className="d3-main">
        {categories.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} className="d3-cat">
            <h2><span>{c.name}</span></h2>
            <div className="d3-grid">
              {c.items.map((i) => <TiltCard key={i.id} item={i} menu={menu} offers={offers} onOpen={() => setOpen(i)} />)}
            </div>
          </section>
        ))}
        {categories.length === 0 && <p className="d3-empty">Nothing matches your search.</p>}
      </main>
      <PoweredBy />

      {open && (
        <div className="d3-modal" onClick={() => setOpen(null)}>
          <div className="d3-modal-inner" onClick={(e) => e.stopPropagation()}>
            <button className="sheet-close" onClick={() => setOpen(null)} aria-label="Close">✕</button>
            <Dish360Viewer item={open} className="d3-viewer" />
            <div className="d3-modal-info">
              <h2><DietDot tags={open.tags} />{open.name}</h2>
              <TagBadges tags={open.tags} />
              {open.description && <p>{open.description}</p>}
              {!open.available && <p className="sold-label">Currently sold out</p>}
              <div className="d3-modal-price"><Price item={open} offers={offers} currency={menu.currency} /></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HeroScene({ item }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !webglAvailable()) return undefined;
    return createDishScene(ref.current, { image: item?.image, model: item?.model, interactive: false, autoRotate: true });
  }, [item?.image, item?.model]);
  return <div ref={ref} className="d3-hero-scene" aria-hidden />;
}

/** Card that tilts in 3D following the pointer (or the phone's motion when tapped). */
function TiltCard({ item, menu, offers, onOpen }) {
  const ref = useRef(null);
  const move = (e) => {
    const el = ref.current; const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${(-y * 14).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(x * 18).toFixed(2)}deg`);
    el.style.setProperty('--gx', `${(x + 0.5) * 100}%`);
    el.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
  };
  const leave = () => { ref.current.style.setProperty('--rx', '0deg'); ref.current.style.setProperty('--ry', '0deg'); };
  const has360 = item.frames.length > 1 || item.model;
  return (
    <button ref={ref} className={`d3-card ${item.available ? '' : 'sold'}`} onPointerMove={move} onPointerLeave={leave} onClick={onOpen}>
      <div className="d3-card-glare" />
      <div className="d3-plate" style={item.image ? { backgroundImage: `url(${item.image})` } : placeholderStyle(item.name)}>
        {!item.image && <span>{item.name[0]}</span>}
      </div>
      <div className="d3-card-body">
        <span className="d3-badge">{has360 ? '↻ 360°' : '3D view'}</span>
        <h3><DietDot tags={item.tags} />{item.name}</h3>
        {item.description && <p>{item.description}</p>}
        <TagBadges tags={item.tags} />
        <Price item={item} offers={offers} currency={menu.currency} />
        {!item.available && <span className="sold-label">Sold out</span>}
      </div>
    </button>
  );
}
