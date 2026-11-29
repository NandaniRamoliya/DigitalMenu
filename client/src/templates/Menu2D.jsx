import { useEffect, useState } from 'react';
import { Contact, DietDot, DietToggle, OffersStrip, PoweredBy, Price, TagBadges, placeholderStyle, scrollToCat, useMenuFilter } from '../components/MenuBits.jsx';

/** Style 2 — 2D attractive: hero, offers, sticky category chips, photo cards, dish detail sheet. */
export default function Menu2D({ menu }) {
  const { query, setQuery, diet, setDiet, offers, categories, hasDiet } = useMenuFilter(menu);
  const [active, setActive] = useState(categories[0]?.id);
  const [open, setOpen] = useState(null);

  // Highlight the category currently on screen.
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive(Number(vis.target.dataset.id));
    }, { rootMargin: '-140px 0px -60% 0px' });
    document.querySelectorAll('.d2-cat').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [categories]);

  useEffect(() => { document.querySelector(`.d2-chip[data-id="${active}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, [active]);

  return (
    <div className="t-2d">
      <header className="d2-hero" style={menu.cover ? { backgroundImage: `linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.7)),url(${menu.cover})` } : undefined}>
        <div className="d2-hero-inner">
          {menu.logo && <img src={menu.logo} alt="" className="d2-logo" />}
          <h1>{menu.name}</h1>
          {menu.tagline && <p>{menu.tagline}</p>}
          <Contact menu={menu} />
        </div>
      </header>

      <OffersStrip offers={offers} currency={menu.currency} className="d2-offers" />

      <div className="d2-sticky">
        <div className="d2-tools">
          <input className="d2-search" placeholder="🔍 Search dishes" value={query} onChange={(e) => setQuery(e.target.value)} />
          {hasDiet && <DietToggle diet={diet} setDiet={setDiet} />}
        </div>
        <nav className="d2-chips">
          {categories.map((c) => (
            <button key={c.id} data-id={c.id} className={`d2-chip ${active === c.id ? 'on' : ''}`} onClick={() => scrollToCat(c.id)}>
              {c.name} <span>{c.items.length}</span>
            </button>
          ))}
        </nav>
      </div>

      <main className="d2-main">
        {categories.length === 0 && <p className="d2-empty">No dishes match your search.</p>}
        {categories.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} data-id={c.id} className="d2-cat">
            <h2>{c.name}</h2>
            <div className="d2-grid">
              {c.items.map((i, n) => (
                <button key={i.id} className={`d2-card ${i.available ? '' : 'sold'}`} style={{ animationDelay: `${Math.min(n, 8) * 40}ms` }} onClick={() => setOpen(i)}>
                  <div className="d2-img" style={i.image ? { backgroundImage: `url(${i.image})` } : placeholderStyle(i.name)}>
                    {!i.image && <span className="d2-initial">{i.name[0]}</span>}
                    {!i.available && <span className="d2-sold">Sold out</span>}
                  </div>
                  <div className="d2-body">
                    <h3><DietDot tags={i.tags} />{i.name}</h3>
                    {i.description && <p>{i.description}</p>}
                    <TagBadges tags={i.tags} />
                    <div className="d2-foot"><Price item={i} offers={offers} currency={menu.currency} /></div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </main>
      <PoweredBy />

      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <button className="sheet-close" onClick={() => setOpen(null)} aria-label="Close">✕</button>
            <div className="sheet-img" style={open.image ? { backgroundImage: `url(${open.image})` } : placeholderStyle(open.name)} />
            <div className="sheet-body">
              <h2><DietDot tags={open.tags} />{open.name}</h2>
              <TagBadges tags={open.tags} />
              {open.description && <p>{open.description}</p>}
              {!open.available && <p className="sold-label">Currently sold out</p>}
              <div className="sheet-price"><Price item={open} offers={offers} currency={menu.currency} /></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
