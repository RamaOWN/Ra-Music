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

const PLAY_HISTORY_KEY = 'playHistory';
const PLAY_HISTORY_LIMIT = 50;

const PlayHistory = {
  load() {
    const data = Store.load(PLAY_HISTORY_KEY, []);
    return Array.isArray(data) ? data : [];
  },
  record(track) {
    if (!track?.videoId) return;
    const list = PlayHistory.load();
    const existing = list.find((item) => item.videoId === track.videoId);
    const now = Date.now();
    if (existing) {
      existing.title = track.title || existing.title;
      existing.artist = track.artist || existing.artist || '';
      existing.thumbnail = track.thumbnail || existing.thumbnail || '';
      existing.duration = track.duration || existing.duration || '';
      existing.album = track.album || existing.album || '';
      existing.url = track.url || existing.url || '';
      existing.playCount = (Number(existing.playCount) || 0) + 1;
      existing.lastPlayed = now;
    } else {
      list.push({
        videoId: track.videoId,
        title: track.title || '',
        artist: track.artist || '',
        thumbnail: track.thumbnail || '',
        duration: track.duration || '',
        album: track.album || '',
        url: track.url || '',
        playCount: 1,
        lastPlayed: now,
      });
    }
    list.sort((a, b) => (b.playCount || 0) - (a.playCount || 0) || (b.lastPlayed || 0) - (a.lastPlayed || 0));
    Store.save(PLAY_HISTORY_KEY, list.slice(0, PLAY_HISTORY_LIMIT));
  },
  top(limit = 8) {
    return PlayHistory.load()
      .sort((a, b) => (b.playCount || 0) - (a.playCount || 0) || (b.lastPlayed || 0) - (a.lastPlayed || 0))
      .slice(0, limit);
  },
};
