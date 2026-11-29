/**
 * Real food photo finder.
 *  - Pexels (set PEXELS_API_KEY, free at pexels.com/api): best quality, free for commercial use.
 *  - Wikimedia Commons (no key needed): real photos under Creative Commons; attribution is stored and shown.
 * Only downloads from these image hosts.
 */
// Wikimedia asks API clients to identify themselves with contact info (PHOTO_CONTACT = your site URL or email);
// identified clients get more generous rate limits.
const UA = `DigitalMenuApp/0.2 (${process.env.PHOTO_CONTACT || 'self-hosted restaurant menu software'})`;
const DOWNLOAD_HOSTS = new Set(['upload.wikimedia.org', 'images.pexels.com']);
const cache = new Map();

export const photoSource = () => (process.env.PEXELS_API_KEY ? 'pexels' : 'wikimedia');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Interactive searches give up quickly; background jobs (auto-fill, demo seed) wait out rate limits.
let patient = false;
export const setPatient = (v) => { patient = v; };

async function fetchRetry(url, opts = {}) {
  const tries = patient ? 6 : 2;
  for (let i = 0; ; i++) {
    const res = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(20000) });
    if ((res.status === 429 || res.status >= 500) && i < tries - 1) {
      const wait = Math.min(Number(res.headers.get('retry-after')) || 2 * (i + 1), patient ? 90 : 5);
      await sleep(wait * 1000);
      continue;
    }
    return res;
  }
}

// Words that describe the menu, not the food, and confuse image search.
const NOISE = /\b(veg|non[- ]?veg|special|spl|combo|regular|large|small|half|full|plate|portion|jain|hotel|house|chef'?s?)\b/gi;
export function cleanQuery(name) {
  return name.replace(/\(.*?\)/g, ' ').replace(NOISE, ' ').replace(/[^\p{L}\p{N}\s&'-]/gu, ' ').replace(/\s+/g, ' ').trim() || name;
}

async function searchPexels(query, limit) {
  const url = `https://api.pexels.com/v1/search?per_page=${limit}&query=${encodeURIComponent(`${query} food`)}`;
  const res = await fetchRetry(url, { headers: { Authorization: process.env.PEXELS_API_KEY } });
  if (!res.ok) throw new Error(`Pexels search failed (${res.status})`);
  const data = await res.json();
  return (data.photos || []).map((p) => ({
    thumb: p.src.medium,
    url: p.src.large,
    credit: `Photo: ${p.photographer} / Pexels`,
    link: p.url,
    width: p.width,
    height: p.height,
  }));
}

const BAD_TITLE = /\b(logo|menu|map|sign|board|label|packag|box|wrapper|advert|poster|diagram|icon|recipe card|book|stamp|coin)\b/i;
const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function searchWikimedia(query, limit) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: String(Math.min(limit * 3, 30)),
    gsrsearch: `${query} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|size|extmetadata|mime',
    iiextmetadatafilter: 'LicenseShortName|Artist', iiurlwidth: '960',
  });
  const res = await fetchRetry(`https://commons.wikimedia.org/w/api.php?${params}`);
  if (res.status === 429) throw Object.assign(new Error('Wikimedia is rate-limiting photo searches. Wait a minute, set PHOTO_CONTACT, or add a free PEXELS_API_KEY.'), { status: 429 });
  if (!res.ok) throw new Error(`Wikimedia search failed (${res.status})`);
  const data = await res.json();
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  return Object.values(data.query?.pages || {})
    .map((p) => ({ p, ii: p.imageinfo?.[0] }))
    .filter(({ p, ii }) => ii && /jpe?g|png|webp/.test(ii.mime) && ii.width >= 500 && ii.height >= 400
      && ii.width / ii.height < 2.2 && ii.height / ii.width < 1.8 && !BAD_TITLE.test(p.title))
    .map(({ p, ii }) => {
      const title = p.title.toLowerCase();
      const score = words.filter((w) => title.includes(w)).length * 10 - (p.index || 0) + (ii.width >= 1200 ? 2 : 0);
      // Thumbnails come from upload.wikimedia.org (originals are rate limited for apps).
      const thumb = (ii.thumburl || ii.url).replace('//thumb.wikimedia.org/', '//upload.wikimedia.org/');
      const m = ii.extmetadata || {};
      const author = stripTags(m.Artist?.value).slice(0, 60) || 'Unknown';
      return {
        score,
        thumb: thumb.replace(/\/960px-/, '/480px-'),
        url: thumb,
        credit: `Photo: ${author} / ${m.LicenseShortName?.value || 'Wikimedia Commons'} (Wikimedia Commons)`,
        link: ii.descriptionurl,
        width: ii.width,
        height: ii.height,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score, ...rest }) => rest);
}

const sentenceCase = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/**
 * Batch lookup: for well-known dishes, the Wikipedia article's lead photo (curated, free licence).
 * One request covers up to 50 dish names, so a whole menu needs only a few requests.
 * Returns Map(name -> { url, credit }).
 */
export async function findWikipediaPhotos(names) {
  const found = new Map();
  const variants = new Map(); // title variant -> original name
  for (const name of names) {
    const q = cleanQuery(name);
    for (const t of [q, sentenceCase(q)]) if (!variants.has(t)) variants.set(t, name);
  }
  const fileFor = new Map(); // original name -> { thumb, file }
  for (const titles of chunk([...variants.keys()], 50)) {
    const params = new URLSearchParams({
      action: 'query', format: 'json', redirects: '1', prop: 'pageimages', piprop: 'name|thumbnail',
      pithumbsize: '960', pilicense: 'free', titles: titles.join('|'),
    });
    const res = await fetchRetry(`https://en.wikipedia.org/w/api.php?${params}`);
    if (!res.ok) throw Object.assign(new Error(`Wikipedia lookup failed (${res.status})`), { status: res.status });
    const q = (await res.json()).query || {};
    const follow = new Map([...(q.normalized || []), ...(q.redirects || [])].map((r) => [r.from, r.to]));
    const pages = new Map(Object.values(q.pages || {}).map((p) => [p.title, p]));
    for (const t of titles) {
      let title = t;
      for (let i = 0; i < 3 && follow.has(title); i++) title = follow.get(title);
      const page = pages.get(title);
      const name = variants.get(t);
      if (page?.thumbnail?.source && page.pageimage && !fileFor.has(name) && !/\.svg/i.test(page.pageimage)) {
        fileFor.set(name, { thumb: page.thumbnail.source.replace('//thumb.wikimedia.org/', '//upload.wikimedia.org/'), file: page.pageimage });
      }
    }
  }
  // Photographer + licence for attribution (one Commons request per 50 files).
  const credits = new Map();
  for (const files of chunk([...new Set([...fileFor.values()].map((f) => f.file))], 50)) {
    try {
      const params = new URLSearchParams({
        action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'extmetadata',
        iiextmetadatafilter: 'LicenseShortName|Artist', titles: files.map((f) => `File:${f}`).join('|'),
      });
      const res = await fetchRetry(`https://commons.wikimedia.org/w/api.php?${params}`);
      const q = res.ok ? (await res.json()).query || {} : {};
      const norm = new Map((q.normalized || []).map((r) => [r.to, r.from]));
      for (const p of Object.values(q.pages || {})) {
        const m = p.imageinfo?.[0]?.extmetadata || {};
        const key = (norm.get(p.title) || p.title).replace(/^File:/, '').replace(/ /g, '_');
        credits.set(key, `Photo: ${stripTags(m.Artist?.value).slice(0, 60) || 'Unknown'} / ${m.LicenseShortName?.value || 'free licence'} (Wikimedia Commons)`);
      }
    } catch { /* credits are best effort */ }
  }
  for (const [name, f] of fileFor) {
    found.set(name, { url: f.thumb, credit: credits.get(f.file.replace(/ /g, '_')) || 'Photo: Wikimedia Commons (free licence)' });
  }
  return found;
}

/** Returns up to `limit` photo candidates for a dish name. */
export async function searchPhotos(name, limit = 8) {
  const query = cleanQuery(name);
  const key = `${photoSource()}:${query.toLowerCase()}:${limit}`;
  if (cache.has(key)) return cache.get(key);
  const search = photoSource() === 'pexels' ? searchPexels : searchWikimedia;
  let results = await search(query, limit);
  // Long names ("Paneer Butter Masala Special") may find nothing: retry with the last two words.
  const words = query.split(' ');
  if (!results.length && words.length > 2) results = await search(words.slice(-2).join(' '), limit);
  cache.set(key, results);
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return results;
}

export async function downloadPhoto(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !DOWNLOAD_HOSTS.has(u.hostname)) {
    throw Object.assign(new Error('Photos can only be imported from Pexels or Wikimedia Commons'), { status: 400 });
  }
  const res = await fetchRetry(u.href);
  if (!res.ok) throw Object.assign(new Error(`Could not download the photo (${res.status})`), { status: 502 });
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 25 * 1024 * 1024) throw Object.assign(new Error('Photo too large'), { status: 400 });
  return buf;
}

/* --------------------------------------------------- bulk auto-fill (background) */

const jobs = new Map(); // restaurantId -> { status, done, total, filled, error }

export function getAutofillJob(restaurantId) {
  return jobs.get(Number(restaurantId)) || null;
}

/**
 * Finds and saves a photo for every dish without one. `save(item, buffer, credit)` persists it.
 * Runs sequentially with a short pause to stay within the photo services' rate limits.
 */
export function startAutofill(restaurantId, items, save) {
  const id = Number(restaurantId);
  const existing = jobs.get(id);
  if (existing?.status === 'running') return existing;
  const job = { status: 'running', done: 0, total: items.length, filled: 0, missed: [], error: null };
  jobs.set(id, job);
  (async () => {
    setPatient(true);
    let batch = new Map();
    if (photoSource() === 'wikimedia') {
      try { batch = await findWikipediaPhotos(items.map((i) => i.name)); } catch (err) { console.warn('[photos] batch lookup:', err.message); }
    }
    for (const item of items) {
      try {
        const [best] = batch.has(item.name) ? [batch.get(item.name)] : await searchPhotos(item.name, 3);
        if (best) {
          await save(item, await downloadPhoto(best.url), best.credit);
          job.filled++;
        } else {
          job.missed.push(item.name);
        }
      } catch (err) {
        if (err.status === 429 && !item.retried) {
          // Rate limited: back off, then try this dish again once.
          item.retried = true;
          await sleep(20000);
          items.splice(job.done + 1, 0, item);
          job.total++;
          job.done++;
          continue;
        }
        job.missed.push(item.name);
        console.warn('[photos]', item.name, err.message);
      }
      job.done++;
      await sleep(250);
    }
    job.status = 'done';
  })().catch((err) => { job.status = 'failed'; job.error = err.message; }).finally(() => {
    if (![...jobs.values()].some((j) => j.status === 'running')) setPatient(false);
  });
  return job;
}
