'use strict';
// Penyimpanan lokal (localStorage) dan komunikasi dengan backend

const Store = {
  load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  },
  save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { console.warn('localStorage penuh atau tidak tersedia'); }
  },
};

const settings = Store.load('settings', { url: '', key: '' });

const Api = {
  configured: () => Boolean(settings.url && settings.key),
  async get(path, params = {}) {
    if (!Api.configured()) throw new Error('Isi Backend URL dan API Key di Pengaturan');
    const url = `${settings.url}${path}?${new URLSearchParams(params)}`;
    let res;
    try {
      res = await fetch(url, { headers: { 'X-API-Key': settings.key }, signal: AbortSignal.timeout(60000) });
    } catch {
      throw new Error('Server tidak bisa dihubungi');
    }
    if (res.status === 401) throw new Error('API Key salah');
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(typeof body.detail === 'string' ? body.detail : `Server error ${res.status}`);
    }
    return res.json();
  },
  streamUrl: (id) => `${settings.url}/stream/${encodeURIComponent(id)}?key=${encodeURIComponent(settings.key)}`,
};

const library = Store.load('library', { favorites: [], playlists: [] });

const Library = {
  save: () => Store.save('library', library),
  isFavorite: (id) => library.favorites.some((t) => t.videoId === id),
  toggleFavorite(track) {
    const i = library.favorites.findIndex((t) => t.videoId === track.videoId);
    if (i >= 0) library.favorites.splice(i, 1);
    else library.favorites.unshift(track);
    Library.save();
  },
  createPlaylist(name) {
    const playlist = { id: String(Date.now()), name, tracks: [] };
    library.playlists.push(playlist);
    Library.save();
    return playlist;
  },
  addTo(playlist, track) {
    if (!playlist.tracks.some((t) => t.videoId === track.videoId)) playlist.tracks.push(track);
    Library.save();
  },
};
