import { useState } from 'react';
import { api } from '../lib/api.js';
import { ALL_TAGS, TAG_META, money } from '../lib/pricing.js';
import DishMedia from './DishMedia.jsx';
import PhotoAutofill from './PhotoAutofill.jsx';

/**
 * Category + dish editor shared by the company Studio and the restaurant owner Panel.
 * `menu` is the full menu object; `setMenu` replaces it locally after each save.
 */
export default function MenuEditor({ menu, setMenu, show360 = menu.template === '3d' }) {
  const base = `/api/menus/${menu.id}`;
  const [newCat, setNewCat] = useState('');
  const [openItem, setOpenItem] = useState(null);
  const [adding, setAdding] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const reload = async () => setMenu((await api.get(base)).menu);
  const guard = (fn) => async (...a) => { setError(''); try { await fn(...a); } catch (e) { setError(e.message); } };

  const patchItemLocal = (item) => setMenu({
    ...menu,
    categories: menu.categories.map((c) => ({
      ...c,
      items: c.id === item.categoryId
        ? (c.items.some((i) => i.id === item.id) ? c.items.map((i) => (i.id === item.id ? item : i)) : [...c.items, item])
        : c.items.filter((i) => i.id !== item.id),
    })),
  });

  const addCategory = guard(async (e) => {
    e.preventDefault();
    if (!newCat.trim()) return;
    await api.post(`${base}/categories`, { name: newCat.trim() });
    setNewCat('');
    await reload();
  });
  const renameCategory = guard(async (c, name) => { if (name && name !== c.name) { await api.patch(`${base}/categories/${c.id}`, { name }); await reload(); } });
  const describeCategory = guard(async (c, description) => { if (description !== c.description) { await api.patch(`${base}/categories/${c.id}`, { description }); await reload(); } });
  const categoryImage = guard(async (c, file) => { if (file) setMenu((await api.upload(`${base}/categories/${c.id}/image`, 'image', file)).menu); });
  const deleteCategory = guard(async (c) => {
    if (!confirm(`Delete "${c.name}" and its ${c.items.length} dishes?`)) return;
    await api.del(`${base}/categories/${c.id}`);
    await reload();
  });
  const moveCategory = guard(async (idx, dir) => {
    const ids = menu.categories.map((c) => c.id);
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    await api.post(`${base}/reorder`, { categories: ids });
    await reload();
  });
  const moveItem = guard(async (cat, idx, dir) => {
    const ids = cat.items.map((i) => i.id);
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    await api.post(`${base}/reorder`, { items: { [cat.id]: ids } });
    await reload();
  });
  const toggleAvailable = guard(async (item) => {
    patchItemLocal({ ...item, available: !item.available });
    patchItemLocal((await api.patch(`${base}/items/${item.id}`, { available: !item.available })).item);
  });

  const q = query.trim().toLowerCase();
  const total = menu.categories.reduce((n, c) => n + c.items.length, 0);

  return (
    <div className="editor stack">
      <div className="row between wrap gap">
        <p className="muted small">{menu.categories.length} categories · {total} dishes</p>
        <input className="search" placeholder="Find a dish…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <PhotoAutofill menu={menu} onDone={reload} />
      {error && <div className="alert error">{error}</div>}

      {menu.categories.map((cat, ci) => {
        const items = q ? cat.items.filter((i) => i.name.toLowerCase().includes(q)) : cat.items;
        if (q && !items.length) return null;
        return (
          <section key={cat.id} className="card editor-cat">
            <div className="editor-cat-head">
              <label className="cat-cover" title="Category card photo (defaults to the first dish photo)">
                {cat.image ? <img src={cat.image} alt="" /> : <span>📷</span>}
                <input type="file" accept="image/*" hidden onChange={(e) => { categoryImage(cat, e.target.files[0]); e.target.value = ''; }} />
              </label>
              <div className="grow stack-sm cat-fields">
                <input className="cat-name" defaultValue={cat.name} onBlur={(e) => renameCategory(cat, e.target.value.trim())} aria-label="Category name" />
                <input className="cat-desc" defaultValue={cat.description} placeholder="Short line, e.g. Hearty plates for every craving" onBlur={(e) => describeCategory(cat, e.target.value.trim())} aria-label="Category subtitle" />
              </div>
              <div className="row gap-sm">
                <button className="icon-btn" title="Move up" onClick={() => moveCategory(ci, -1)}>↑</button>
                <button className="icon-btn" title="Move down" onClick={() => moveCategory(ci, 1)}>↓</button>
                <button className="icon-btn danger" title="Delete category" onClick={() => deleteCategory(cat)}>🗑</button>
              </div>
            </div>

            <ul className="dish-list">
              {items.map((item, ii) => (
                <li key={item.id} className={`dish-row ${item.available ? '' : 'off'}`}>
                  <div className="dish-row-main" onClick={() => setOpenItem(openItem === item.id ? null : item.id)}>
                    <div className="dish-thumb" style={item.image ? { backgroundImage: `url(${item.image})` } : undefined}>{!item.image && '🍽️'}</div>
                    <div className="dish-info">
                      <div className="dish-name">
                        {item.tags.filter((t) => TAG_META[t]?.color).map((t) => <span key={t} className="diet-dot" style={{ '--c': TAG_META[t].color }} title={TAG_META[t].label} />)}
                        {item.name}
                        {(item.frames.length > 0 || item.model) && <span className="pill soft xsmall">360°</span>}
                      </div>
                      <div className="muted small ellipsis">{item.description}</div>
                    </div>
                    <div className="dish-price">
                      {item.variants.length ? item.variants.map((v) => `${v.label} ${money(v.price, menu.currency)}`).join(' · ') : money(item.price, menu.currency) || <span className="muted">no price</span>}
                    </div>
                  </div>
                  <div className="dish-row-actions">
                    <label className="switch" title={item.available ? 'Available' : 'Sold out'}>
                      <input type="checkbox" checked={item.available} onChange={() => toggleAvailable(item)} />
                      <span />
                    </label>
                    {!q && <>
                      <button className="icon-btn" onClick={() => moveItem(cat, ii, -1)} title="Move up">↑</button>
                      <button className="icon-btn" onClick={() => moveItem(cat, ii, 1)} title="Move down">↓</button>
                    </>}
                  </div>
                  {openItem === item.id && (
                    <ItemForm
                      menu={menu}
                      item={item}
                      show360={show360}
                      onSaved={(it) => { patchItemLocal(it); setOpenItem(null); }}
                      onItem={patchItemLocal}
                      onDelete={guard(async () => {
                        if (!confirm(`Delete "${item.name}"?`)) return;
                        await api.del(`${base}/items/${item.id}`);
                        setOpenItem(null);
                        await reload();
                      })}
                      onCancel={() => setOpenItem(null)}
                    />
                  )}
                </li>
              ))}
            </ul>

            {adding === cat.id ? (
              <ItemForm
                menu={menu}
                item={{ categoryId: cat.id, name: '', description: '', price: null, variants: [], tags: [], available: true }}
                onSaved={(it) => { patchItemLocal(it); setAdding(null); setOpenItem(it.id); }}
                onCancel={() => setAdding(null)}
              />
            ) : (
              <button className="btn ghost sm add-dish" onClick={() => setAdding(cat.id)}>+ Add dish</button>
            )}
          </section>
        );
      })}

      <form className="card row gap" onSubmit={addCategory}>
        <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="New category, e.g. Desserts" />
        <button className="btn">+ Add category</button>
      </form>
    </div>
  );
}

function ItemForm({ menu, item, show360, onSaved, onItem, onDelete, onCancel }) {
  const isNew = !item.id;
  const [f, setF] = useState({
    name: item.name,
    description: item.description || '',
    price: item.price ?? '',
    variants: item.variants.length ? item.variants : [],
    tags: item.tags,
    categoryId: item.categoryId,
    calories: item.calories ?? '',
    prepTime: item.prepTime ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggleTag = (t) => setF({ ...f, tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] });
  const setVariant = (i, k, v) => setF({ ...f, variants: f.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    const variants = f.variants.filter((v) => v.label && v.price !== '');
    const body = {
      ...f,
      categoryId: Number(f.categoryId),
      variants,
      price: variants.length ? Math.min(...variants.map((v) => Number(v.price))) : f.price,
    };
    try {
      const d = isNew
        ? await api.post(`/api/menus/${menu.id}/items`, body)
        : await api.patch(`/api/menus/${menu.id}/items/${item.id}`, body);
      onSaved(d.item);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <form className="item-form" onSubmit={save} onClick={(e) => e.stopPropagation()}>
      <div className="grid item-grid">
        <label className="span2">Dish name<input value={f.name} onChange={set('name')} required autoFocus={isNew} /></label>
        {f.variants.length === 0 && <label>Price ({menu.currency})<input type="number" step="0.01" min="0" inputMode="decimal" value={f.price} onChange={set('price')} /></label>}
        <label>Category
          <select value={f.categoryId} onChange={set('categoryId')}>
            {menu.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <div className="grid item-grid">
        <label>Calories (kcal)<input type="number" min="0" inputMode="numeric" value={f.calories} onChange={set('calories')} placeholder="optional" /></label>
        <label>Prep time (min)<input type="number" min="0" inputMode="numeric" value={f.prepTime} onChange={set('prepTime')} placeholder="optional" /></label>
      </div>
      <label>Description<textarea rows={2} value={f.description} onChange={set('description')} placeholder="Ingredients, taste, serving size…" /></label>

      <div className="stack-sm">
        <span className="label">Sizes / portions <span className="muted xsmall">(e.g. Half / Full, Regular / Large)</span></span>
        {f.variants.map((v, i) => (
          <div key={i} className="row gap-sm">
            <input placeholder="Label" value={v.label} onChange={(e) => setVariant(i, 'label', e.target.value)} />
            <input placeholder="Price" type="number" step="0.01" min="0" value={v.price} onChange={(e) => setVariant(i, 'price', e.target.value)} />
            <button type="button" className="icon-btn danger" onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <button type="button" className="btn ghost sm self-start" onClick={() => setF({
          ...f,
          variants: f.variants.length ? [...f.variants, { label: '', price: '' }] : [{ label: 'Regular', price: f.price }, { label: 'Large', price: '' }],
        })}>+ Add size</button>
      </div>

      <div className="stack-sm">
        <span className="label">Tags</span>
        <div className="chips">
          {ALL_TAGS.map((t) => (
            <button type="button" key={t} className={`chip ${f.tags.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(t)}>
              {TAG_META[t].icon || <span className="diet-dot" style={{ '--c': TAG_META[t].color }} />} {TAG_META[t].label}
            </button>
          ))}
        </div>
      </div>

      {!isNew && <DishMedia menuId={menu.id} item={item} onItem={onItem} show360={show360} />}

      {error && <div className="alert error">{error}</div>}
      <div className="row between">
        {!isNew ? <button type="button" className="btn ghost danger sm" onClick={onDelete}>Delete dish</button> : <span />}
        <div className="row gap-sm">
          <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Add dish' : 'Save'}</button>
        </div>
      </div>
    </form>
  );
}
