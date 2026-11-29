import { useEffect, useRef, useState } from 'react';
import {
  DietDot, DishImage, MetaInfo, OffersStrip, PhotoCredit, PoweredBy, Price, Ribbon, TagBadges, useMenuFilter,
} from '../components/MenuBits.jsx';

/**
 * Style 2 — "2D Classic": warm, photo-led menu.
 * Home: restaurant brand + category cards (photo fading into white).
 * Menu: sticky category tabs, dish rows (photo, ribbon, description, price, kcal/time), dish bottom sheet.
 */
export default function Menu2D({ menu }) {
  const f = useMenuFilter(menu);
  const single = menu.categories.length <= 1;
  const [view, setView] = useState(single ? 'menu' : 'home');
  const [target, setTarget] = useState(null);
  const [open, setOpen] = useState(null);

  // Browser/phone back button returns from the dish list to the category cards.
  useEffect(() => {
    const onPop = () => { setOpen(null); if (!single) setView(location.hash.startsWith('#menu') ? 'menu' : 'home'); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [single]);

  const openCategory = (id) => {
    setTarget(id);
    setView('menu');
    history.pushState(null, '', `#menu-${id}`);
    window.scrollTo(0, 0);
  };
  const goHome = () => (location.hash ? history.back() : setView('home'));

  return (
    <div className="t-classic">
      <Header menu={menu} onBack={view === 'menu' && !single ? goHome : null} f={f} />
      {view === 'home'
        ? <Home menu={menu} offers={f.offers} onOpen={openCategory} />
        : <DishList menu={menu} f={f} target={target} onOpen={setOpen} />}
      <PoweredBy />
      <ContactFab menu={menu} />
      {open && <DishSheet item={open} menu={menu} offers={f.offers} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Header({ menu, onBack, f }) {
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: menu.name, url: location.href.split('#')[0] });
      else { await navigator.clipboard.writeText(location.href.split('#')[0]); alert('Menu link copied'); }
    } catch { /* cancelled */ }
  };
  const wa = menu.phone && `https://wa.me/${menu.phone.replace(/[^\d]/g, '')}`;
  return (
    <header className="c-head">
      <div className="c-top">
        {onBack ? <button className="c-round light" onClick={onBack} aria-label="Back to categories">←</button> : <span />}
        <div className="c-actions">
          {menu.address && <a className="c-round" href={`https://maps.google.com/?q=${encodeURIComponent(menu.address)}`} target="_blank" rel="noreferrer" aria-label="Location">
            <svg viewBox="0 0 24 24"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15 12 21 12 21Z" /><circle cx="12" cy="10" r="2.3" /></svg></a>}
          {wa && <a className="c-round" href={wa} target="_blank" rel="noreferrer" aria-label="WhatsApp">
            <svg viewBox="0 0 24 24"><path d="M4 20l1.2-3.8A8 8 0 1 1 8 19Z" /><path d="M9 9.5c.3 2 2.3 4.2 4.6 4.8l1-1.2 1.8.8c-.2 1.2-1.2 1.9-2.4 1.8-3.3-.4-6-3.2-6.4-6.4 0-1.2.7-2.2 1.8-2.4l.8 1.8Z" /></svg></a>}
          <button className="c-round light" onClick={share} aria-label="Share menu">
            <svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5" /></svg>
          </button>
        </div>
      </div>
      {menu.tagline && <p className="c-tagline">{menu.tagline}</p>}
      <div className="c-brand">
        {menu.logo ? <img src={menu.logo} alt={menu.name} className="c-logo" /> : <h1 className="c-name">{menu.name}</h1>}
        {f.hasDiet && (
          <div className="c-diet">
            {[['all', 'All'], ['veg', 'Veg'], ['non-veg', 'Non-veg']].map(([k, l]) => (
              <button key={k} className={f.diet === k ? 'on' : ''} onClick={() => f.setDiet(k)}>
                {k !== 'all' && <i className={`dot ${k}`} />}{l}
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}

function Home({ menu, offers, onOpen }) {
  return (
    <main className="c-home">
      <OffersStrip offers={offers} currency={menu.currency} className="c-offers" />
      <div className="c-cats">
        {menu.categories.map((c, n) => (
          <button key={c.id} className="c-catcard" style={{ animationDelay: `${n * 60}ms` }} onClick={() => onOpen(c.id)}>
            {c.image && <img src={c.image} alt="" loading={n < 4 ? 'eager' : 'lazy'} />}
            <span className="c-catfade" />
            <span className="c-cattext">
              <strong>{c.name}</strong>
              <small>{c.description || `${c.items.length} ${c.items.length === 1 ? 'dish' : 'dishes'}`}</small>
            </span>
          </button>
        ))}
      </div>
    </main>
  );
}

function DishList({ menu, f, target, onOpen }) {
  const [active, setActive] = useState(target || f.categories[0]?.id);
  const [searching, setSearching] = useState(false);
  const tabsRef = useRef(null);
  const jumping = useRef(false);

  const jump = (id, smooth = true) => {
    const el = document.getElementById(`cat-${id}`);
    if (!el) return;
    setActive(id);
    jumping.current = true;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 64, behavior: smooth ? 'smooth' : 'instant' });
    setTimeout(() => { jumping.current = false; }, 700);
  };

  useEffect(() => { if (target) requestAnimationFrame(() => jump(target, false)); }, [target]);

  // Scroll-spy: underline the category currently on screen.
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      if (jumping.current) return;
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive(Number(vis.target.dataset.id));
    }, { rootMargin: '-80px 0px -65% 0px' });
    document.querySelectorAll('.c-section').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [f.categories]);

  useEffect(() => {
    tabsRef.current?.querySelector(`[data-id="${active}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [active]);

  return (
    <main className="c-menu">
      <nav className="c-tabs">
        <button className="c-searchbtn" onClick={() => setSearching(!searching)} aria-label="Search">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        </button>
        <div className="c-tablist" ref={tabsRef}>
          {f.categories.map((c) => (
            <button key={c.id} data-id={c.id} className={active === c.id ? 'on' : ''} onClick={() => jump(c.id)}>{c.name}</button>
          ))}
        </div>
      </nav>
      {searching && (
        <div className="c-search">
          <input autoFocus placeholder="Search dishes…" value={f.query} onChange={(e) => f.setQuery(e.target.value)} />
          {f.query && <button onClick={() => f.setQuery('')} aria-label="Clear">✕</button>}
        </div>
      )}
      {f.categories.length === 0 && <p className="c-empty">No dishes match.</p>}
      {f.categories.map((c) => (
        <section key={c.id} id={`cat-${c.id}`} data-id={c.id} className="c-section">
          <h2>{c.name}</h2>
          {c.description && <p className="c-secdesc">{c.description}</p>}
          <div className="c-rows">
            {c.items.map((i) => (
              <button key={i.id} className={`c-row ${i.available ? '' : 'sold'}`} onClick={() => onOpen(i)}>
                <DishImage item={i} className="c-rowimg">{!i.available && <span className="c-sold">Sold out</span>}</DishImage>
                <div className="c-rowbody">
                  <h3><DietDot tags={i.tags} />{i.name}</h3>
                  {i.description && <p>{i.description}</p>}
                  <div className="c-rowfoot">
                    <Price item={i} offers={f.offers} currency={menu.currency} compact />
                    <MetaInfo item={i} />
                  </div>
                </div>
                <Ribbon tags={i.tags} />
              </button>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}

function DishSheet({ item, menu, offers, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="c-sheetwrap" onClick={onClose}>
      <div className="c-sheet" onClick={(e) => e.stopPropagation()}>
        <button className="c-sheetclose" onClick={onClose} aria-label="Close">✕</button>
        <DishImage item={item} className="c-sheetimg"><Ribbon tags={item.tags} className="bottom" /></DishImage>
        <div className="c-sheetbody">
          <div className="c-sheettitle">
            <h2><DietDot tags={item.tags} />{item.name}</h2>
            {!item.variants.length && <Price item={item} offers={offers} currency={menu.currency} />}
          </div>
          {item.description && <p className="c-sheetdesc">{item.description}</p>}
          {item.variants.length > 0 && <Price item={item} offers={offers} currency={menu.currency} />}
          <div className="c-sheetinfo">
            <MetaInfo item={item} pills />
            <TagBadges tags={item.tags} />
          </div>
          {!item.available && <p className="sold-label">Currently sold out</p>}
          <PhotoCredit item={item} />
        </div>
      </div>
    </div>
  );
}

function ContactFab({ menu }) {
  if (!menu.phone) return null;
  return (
    <a className="c-fab" href={`tel:${menu.phone.replace(/\s/g, '')}`}>
      Call to order <span aria-hidden>→</span>
    </a>
  );
}
