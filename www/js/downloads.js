'use strict';
// Unduhan offline: audio dan sampul disimpan di IndexedDB, di dalam aplikasi

const Downloads = (() => {
  const saved = new Map();   // videoId -> { track, url, art, size, savedAt }
  const pending = new Map(); // videoId -> { track, ratio, controller }, diproses berurutan
  const listeners = [];
  let running = false;
  const emit = (event) => listeners.forEach((fn) => fn(event));

  const opened = new Promise((resolve, reject) => {
    const request = indexedDB.open('musikku', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('songs', { keyPath: 'track.videoId' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  async function db(mode, action) {
    const database = await opened;
    return new Promise((resolve, reject) => {
      const tx = database.transaction('songs', mode);
      const request = action(tx.objectStore('songs'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  function remember({ track, blob, art, savedAt }) {
    saved.set(track.videoId, {
      track, savedAt, size: blob.size,
      url: URL.createObjectURL(blob),
      art: art ? URL.createObjectURL(art) : null,
    });
  }

  async function fetchAudio(id, job) {
    const { controller } = job;
    let timer;
    // batal kalau 60 detik tidak ada data sama sekali
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => controller.abort('timeout'), 60000); };
    alive();
    try {
      const res = await fetch(Api.streamUrl(id), { signal: controller.signal });
      if (res.status === 401) throw new Error('API Key salah');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(typeof body.detail === 'string' ? body.detail : `Server error ${res.status}`);
      }
      const total = Number(res.headers.get('Content-Length'));
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        alive();
        chunks.push(value);
        received += value.length;
        if (total) { job.ratio = received / total; emit({ type: 'progress' }); }
      }
      if (!received || (total && received !== total)) throw new Error('Unduhan terputus');
      return new Blob(chunks, { type: res.headers.get('Content-Type') || 'audio/mp4' });
    } finally {
      clearTimeout(timer);
    }
  }

  // Sampul boleh gagal; lagunya tetap tersimpan
  async function fetchArt(url) {
    if (!url) return null;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      return res.ok ? await res.blob() : null;
    } catch { return null; }
  }

  function explain(err, signal) {
    if (signal.reason === 'timeout') return 'server terlalu lama merespons';
    if (err?.name === 'QuotaExceededError') return 'penyimpanan penuh';
    if (err instanceof TypeError) return 'koneksi ke server gagal';
    return err?.message || 'kesalahan tidak dikenal';
  }

  async function work() {
    if (running) return;
    running = true;
    while (pending.size) {
      const [id, job] = pending.entries().next().value;
      const { signal } = job.controller;
      try {
        const blob = await fetchAudio(id, job);
        const record = { track: job.track, blob, art: await fetchArt(job.track.thumbnail), savedAt: Date.now() };
        if (!signal.aborted) {
          await db('readwrite', (store) => store.put(record));
          remember(record);
          emit({ type: 'done', track: job.track });
        }
      } catch (err) {
        // dibatalkan pengguna: diam saja
        if (!signal.aborted || signal.reason === 'timeout') {
          emit({ type: 'error', message: `Gagal mengunduh "${job.track.title}": ${explain(err, signal)}` });
        }
      }
      if (pending.get(id) === job) pending.delete(id);
      emit({ type: 'change' });
    }
    running = false;
  }

  function add(track) {
    const id = track.videoId;
    if (saved.has(id) || pending.has(id)) return;
    if (!Api.configured()) return emit({ type: 'error', message: 'Atur server dulu di Pengaturan' });
    navigator.storage?.persist?.(); // minta agar data tidak dihapus otomatis
    pending.set(id, { track, ratio: 0, controller: new AbortController() });
    emit({ type: 'change' });
    work();
  }

  function cancel(id) {
    pending.get(id)?.controller.abort();
    pending.delete(id);
    emit({ type: 'change' });
  }

  async function remove(id) {
    const item = saved.get(id);
    if (!item) return;
    try {
      await db('readwrite', (store) => store.delete(id));
    } catch {
      return emit({ type: 'error', message: 'Gagal menghapus unduhan' });
    }
    saved.delete(id);
    // jangan cabut URL lagu yang sedang dipakai pemutar
    if (document.getElementById('audio').src !== item.url) URL.revokeObjectURL(item.url);
    emit({ type: 'change' });
  }

  db('readonly', (store) => store.getAll())
    .then((rows) => { rows.forEach(remember); emit({ type: 'ready' }); })
    .catch((err) => console.warn('unduhan tidak bisa dibaca:', err?.message));

  const newest = () => [...saved.values()].sort((a, b) => b.savedAt - a.savedAt);

  return {
    on: (fn) => listeners.push(fn),
    add, cancel, remove,
    has: (id) => saved.has(id),
    url: (id) => saved.get(id)?.url,
    art: (id) => saved.get(id)?.art,
    progress: (id) => pending.get(id)?.ratio, // undefined kalau tidak sedang diunduh
    list: () => [...[...pending.values()].map((j) => j.track), ...newest().map((s) => s.track)],
    count: () => saved.size,
    bytes: () => newest().reduce((sum, s) => sum + s.size, 0),
  };
})();
