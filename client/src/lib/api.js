async function request(method, url, body) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, opts);
  } catch {
    throw new Error('Cannot reach the DigitalMenu server. Check your connection and that the server is running.');
  }
  if (url.startsWith('/api/') && res.headers.get('X-App') !== 'digitalmenu') {
    throw new Error(res.status === 502 || res.status === 504
      ? 'The DigitalMenu API server is not running. Start it with "npm run dev" and check the terminal for errors.'
      : `Another program answered instead of the DigitalMenu API (HTTP ${res.status}). `
        + 'Something else is using the API port — stop it or change PORT in .env, then restart "npm run dev".');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

export const api = {
  get: (u) => request('GET', u),
  post: (u, b) => request('POST', u, b),
  patch: (u, b) => request('PATCH', u, b),
  del: (u) => request('DELETE', u),
  upload: (u, field, files, extra = {}) => {
    const fd = new FormData();
    for (const f of [].concat(files)) fd.append(field, f, f.name || `${field}.jpg`);
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    return request('POST', u, fd);
  },
};
