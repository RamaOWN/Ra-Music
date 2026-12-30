'use strict';
const Store = {
  load(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch { return fallback; }
  },
  save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { console.warn('localStorage penuh atau tidak tersedia'); }
  }
};

const settings = Store.load('settings', { url: 'http://127.0.0.1:7860', key: 'rahasia123' });
const library = Store.load('library', { favorites: [], playlists: [] });

const Api = {
  configured: () => Boolean(settings.url && settings.key),
  async get(path, params = {}) {
    if (!Api.configured()) throw new Error('Isi Backend URL dan API Key di Pengaturan');
    const url = `${settings.url}${path}?${new URLSearchParams(params)}`;
    let res;
    try { res = await fetch(url, { headers: { 'X-API-Key': settings.key }, signal: AbortSignal.timeout(60000) }); }
    catch { throw new Error('Server tidak bisa dihubungi'); }
    if (res.status === 401) throw new Error('API Key salah');
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(typeof body.detail === 'string' ? body.detail : `Server error ${res.status}`);
    }
    return res.json();
  },
  streamUrl: (id) => `${settings.url}/stream/${encodeURIComponent(id)}?key=${encodeURIComponent(settings.key)}`
};

const Library = {
  save: () => Store.save('library', library),
  isFavorite: (id) => library.favorites.some((t) => t.videoId === id),
  toggleFavorite(track) {
    const i = library.favorites.findIndex((t) => t.videoId === track.videoId);
    if (i >= 0) library.favorites.splice(i, 1); else library.favorites.unshift(track);
    Library.save();
  },
  createPlaylist(name) {
    const playlist = { id: String(Date.now()), name, tracks: [] }; library.playlists.push(playlist); Library.save(); return playlist;
  },
  addTo(playlist, track) {
    if (!playlist.tracks.some((t) => t.videoId === track.videoId)) playlist.tracks.push(track);
    Library.save();
  }
};

const PlayHistory = (() => {
  const KEY = 'playHistory';
  const MAX_ITEMS = 60;
  let items = Store.load(KEY, []);
  if (!Array.isArray(items)) items = [];

  const save = () => Store.save(KEY, items);

  function record(track) {
    if (!track?.videoId) return;
    const now = Date.now();
    const existing = items.find((item) => item.videoId === track.videoId);
    if (existing) {
      existing.title = track.title || existing.title;
      existing.artist = track.artist || existing.artist || '';
      existing.thumbnail = track.thumbnail || existing.thumbnail || '';
      if (track.duration) existing.duration = track.duration;
      if (track.album) existing.album = track.album;
      if (track.url) existing.url = track.url;
      existing.playCount = (Number(existing.playCount) || 0) + 1;
      existing.lastPlayed = now;
    } else {
      items.push({
        videoId: track.videoId,
        url: track.url || '',
        title: track.title || 'Tanpa judul',
        artist: track.artist || '',
        thumbnail: track.thumbnail || '',
        duration: track.duration || '',
        album: track.album || '',
        playCount: 1,
        lastPlayed: now,
      });
    }
    if (items.length > MAX_ITEMS) {
      items.sort((a, b) => (b.playCount - a.playCount) || (b.lastPlayed - a.lastPlayed));
      items = items.slice(0, MAX_ITEMS);
    }
    save();
  }

  function top(limit = 8) {
    return [...items]
      .sort((a, b) => ((Number(b.playCount) || 0) - (Number(a.playCount) || 0)) || ((Number(b.lastPlayed) || 0) - (Number(a.lastPlayed) || 0)))
      .slice(0, limit);
  }

  return { record, top, all: () => [...items] };
})();
