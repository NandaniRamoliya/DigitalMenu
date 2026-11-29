import { useMemo } from 'react';
import { liveOffers } from '../lib/pricing.js';
import { Contact, DietDot, OffersStrip, PoweredBy, Price, TagBadges, scrollToCat } from '../components/MenuBits.jsx';

/** Style 1 — Simple: fast, text-first, printed-menu feel. */
export default function SimpleMenu({ menu }) {
  const offers = useMemo(() => liveOffers(menu), [menu]);
  return (
    <div className="t-simple">
      <header className="s-head">
        {menu.logo && <img src={menu.logo} alt="" className="s-logo" />}
        <h1>{menu.name}</h1>
        {menu.tagline && <p className="s-tagline">{menu.tagline}</p>}
        <Contact menu={menu} />
      </header>
      <OffersStrip offers={offers} currency={menu.currency} className="s-offers" />
      {menu.categories.length > 1 && (
        <nav className="s-nav">{menu.categories.map((c) => <button key={c.id} onClick={() => scrollToCat(c.id)}>{c.name}</button>)}</nav>
      )}
      <main>
        {menu.categories.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} className="s-cat">
            <h2>{c.name}</h2>
            {c.items.map((i) => (
              <article key={i.id} className={`s-item ${i.available ? '' : 'sold'}`}>
                <div className="s-line">
                  <span className="s-name"><DietDot tags={i.tags} />{i.name}</span>
                  <span className="s-dots" />
                  <Price item={i} offers={offers} currency={menu.currency} compact />
                </div>
                {(i.description || !i.available) && <p className="s-desc">{!i.available && <b className="sold-label">Sold out · </b>}{i.description}</p>}
                <TagBadges tags={i.tags} />
              </article>
            ))}
          </section>
        ))}
      </main>
      <PoweredBy />
    </div>
  );
}
