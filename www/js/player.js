'use strict';
// Antrean, elemen <audio>, dan kontrol media (notifikasi / lock screen)

const audio = document.getElementById('audio');

const Player = (() => {
  const saved = Store.load('session', {});
  let queue = saved.queue || [];
  let index = queue[saved.index] ? saved.index : -1;
  let shuffle = Boolean(saved.shuffle);
  let repeat = saved.repeat || 'off'; // off | all | one
  let original = null;   // urutan sebelum di-shuffle
  let generation = 0;    // berubah saat antrean diganti, agar hasil upnext lama diabaikan
  let filling = null;
  let loadedId = null;
  let failures = 0;
  let wantPlay = false;
  const listeners = [];

  const current = () => queue[index] || null;
  const emit = (event) => listeners.forEach((fn) => fn(event));
  const persist = () => Store.save('session', { queue, index, shuffle, repeat });

  function shuffled(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function shuffleUpcoming() {
    queue = queue.slice(0, index + 1).concat(shuffled(queue.slice(index + 1)));
  }

  function load(autoplay = true) {
    const track = current();
    if (!track) return;
    const offline = Downloads.url(track.videoId); // lagu yang sudah diunduh tidak perlu server
    if (!offline && !Api.configured()) return emit({ type: 'error', message: 'Atur server dulu di Pengaturan' });
    loadedId = track.videoId;
    wantPlay = autoplay;
    audio.src = offline || Api.streamUrl(track.videoId);
    if (autoplay) play();
    persist();
    updateMetadata();
    emit({ type: 'track' });
    fillQueue();
  }

  function play() {
    const track = current();
    if (!track) return;
    wantPlay = true;
    if (loadedId !== track.videoId || audio.error) return load(true);
    audio.play().catch((err) => {
      if (err.name === 'NotAllowedError') emit({ type: 'error', message: 'Tekan Play untuk memutar' });
    });
  }

  function pause() {
    wantPlay = false;
    audio.pause();
    syncState();
  }

  // Autoplay radio: tambah lagu saat antrean hampir habis
  function fillQueue() {
    if (filling || repeat !== 'off' || !queue.length || queue.length - index > 3) return filling;
    const mine = generation;
    const seed = queue[queue.length - 1].videoId;
    filling = Api.get('/upnext', { videoId: seed })
      .then(({ tracks }) => {
        if (mine !== generation) return;
        const known = new Set(queue.map((t) => t.videoId));
        const fresh = tracks.filter((t) => !known.has(t.videoId));
        queue.push(...(shuffle ? shuffled(fresh) : fresh));
        original?.push(...fresh);
        persist();
        emit({ type: 'queue' });
      })
      .catch((err) => console.warn('upnext gagal:', err.message))
      .finally(() => { filling = null; });
    return filling;
  }

  function setQueue(tracks, start = 0) {
    generation++;
    filling = null;
    queue = [...tracks];
    index = start;
    original = null;
    if (shuffle) {
      original = [...queue];
      const first = queue.splice(index, 1)[0];
      queue = [first, ...shuffled(queue)];
      index = 0;
    }
    failures = 0;
    emit({ type: 'queue' });
    load();
  }

  async function next(auto = false) {
    if (!queue.length) return;
    if (auto && repeat === 'one') { audio.currentTime = 0; return play(); }
    if (index >= queue.length - 1) {
      const mine = generation;
      if (repeat === 'off') await fillQueue();
      if (mine !== generation) return; // antrean sudah diganti selagi menunggu
      if (index >= queue.length - 1) {
        if (repeat === 'off' && auto) { wantPlay = false; return syncState(); }
        index = -1;
      }
    }
    index++;
    load();
  }

  function previous() {
    if (audio.currentTime > 3 || index <= 0) {
      audio.currentTime = 0;
      return play();
    }
    index--;
    load();
  }

  function jump(i) { index = i; load(); }

  function addToQueue(track, playNext = false) {
    if (!queue.length) return setQueue([track]);
    if (current().videoId === track.videoId) return;
    const existing = queue.findIndex((t) => t.videoId === track.videoId);
    if (existing >= 0) {
      queue.splice(existing, 1);
      if (existing < index) index--;
    }
    queue.splice(playNext ? index + 1 : queue.length, 0, track);
    if (original && existing < 0) original.push(track);
    persist();
    emit({ type: 'queue' });
  }

  function toggleShuffle() {
    shuffle = !shuffle;
    if (shuffle) {
      original = [...queue];
      shuffleUpcoming();
    } else if (original) {
      const id = current()?.videoId;
      queue = original;
      index = queue.findIndex((t) => t.videoId === id);
      original = null;
    }
    persist();
    emit({ type: 'queue' });
    emit({ type: 'mode' });
  }

  function cycleRepeat() {
    repeat = { off: 'all', all: 'one', one: 'off' }[repeat];
    persist();
    emit({ type: 'mode' });
    fillQueue();
  }

  function seek(seconds) {
    if (!Number.isFinite(audio.duration) || !Number.isFinite(seconds)) return;
    audio.currentTime = Math.min(Math.max(seconds, 0), audio.duration);
    syncPositionState(true);
  }

  // ---------- Media Session: Web API (browser/WebView) + plugin native (APK) ----------
  const native = window.Capacitor?.Plugins?.MediaControls;
  const APP_NAME = 'Musikku';
  const DEFAULT_ARTWORK = (() => {
    try { return new URL('img/default-cover.png', window.location.href).href; }
    catch { return 'img/default-cover.png'; }
  })();
  const hasMediaSession = 'mediaSession' in navigator && Boolean(navigator.mediaSession);
  const session = hasMediaSession ? navigator.mediaSession : null;
  let lastPositionSync = 0;
  let metadataRequestId = 0;

  function buildArtwork(src) {
    const url = src || DEFAULT_ARTWORK;
    if (url === DEFAULT_ARTWORK) {
      return [{ src: DEFAULT_ARTWORK, sizes: '512x512', type: 'image/png' }];
    }
    return [{ src: url, sizes: '544x544' }];
  }

  function applyMediaMetadata(track, artworkSrc) {
    if (!hasMediaSession || typeof window.MediaMetadata !== 'function') return;
    try {
      session.metadata = new MediaMetadata({
        title: track.title || 'Tanpa judul',
        artist: track.artist || '',
        album: track.album || APP_NAME,
        artwork: buildArtwork(artworkSrc),
      });
    } catch (err) {
      console.warn('MediaMetadata gagal:', err?.message || err);
    }
  }

  function syncPositionState(force = false) {
    if (!hasMediaSession || typeof session.setPositionState !== 'function') return;
    const now = Date.now();
    if (!force && now - lastPositionSync < 1000) return;
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    if (duration <= 0) return;
    const position = Math.min(Math.max(audio.currentTime || 0, 0), duration);
    const playbackRate = Number.isFinite(audio.playbackRate) && audio.playbackRate > 0 ? audio.playbackRate : 1;
    lastPositionSync = now;
    try {
      session.setPositionState({ duration, position, playbackRate });
    } catch { /* sebagian WebView Android lama belum mendukung */ }
  }

  function syncState() {
    const track = current();
    if (!track) {
      if (hasMediaSession) {
        try { session.playbackState = 'none'; } catch { /* tidak didukung */ }
      }
      return;
    }
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    const position = Math.min(Math.max(audio.currentTime || 0, 0), duration);
    // wantPlay menjaga status "playing" selama pergantian lagu / buffering
    const playing = wantPlay;
    if (hasMediaSession) {
      try { session.playbackState = playing ? 'playing' : 'paused'; } catch { /* tidak didukung */ }
      syncPositionState(true);
    }
    native?.update({
      title: track.title || '', artist: track.artist || '', album: track.album || APP_NAME,
      artwork: track.thumbnail || DEFAULT_ARTWORK, playing, position, duration,
    }).catch((err) => console.warn(err.message));
  }

  function updateMetadata() {
    const track = current();
    if (!track) return;
    const reqId = ++metadataRequestId;
    const artUrl = Downloads.art(track.videoId) || track.thumbnail || '';
    applyMediaMetadata(track, artUrl || DEFAULT_ARTWORK);
    // Jika thumbnail gagal dimuat, fallback ke gambar default lokal
    if (artUrl && artUrl !== DEFAULT_ARTWORK) {
      const probe = new Image();
      probe.onerror = () => {
        if (reqId !== metadataRequestId || current()?.videoId !== track.videoId) return;
        applyMediaMetadata(track, DEFAULT_ARTWORK);
      };
      probe.src = artUrl;
    }
    syncState();
  }

  const actions = {
    play, pause,
    next: () => next(),
    previous,
    seek: (position) => seek(position),
  };
  if (hasMediaSession && typeof session.setActionHandler === 'function') {
    const map = {
      play,
      pause,
      stop: pause,
      nexttrack: () => next(),
      previoustrack: previous,
      seekto: (details) => {
        if (!details || !Number.isFinite(details.seekTime)) return;
        if (details.fastSeek && typeof audio.fastSeek === 'function') {
          try { audio.fastSeek(details.seekTime); } catch { seek(details.seekTime); }
        } else {
          seek(details.seekTime);
        }
        syncPositionState(true);
      },
      seekbackward: (details) => seek(audio.currentTime - (details?.seekOffset || 10)),
      seekforward: (details) => seek(audio.currentTime + (details?.seekOffset || 10)),
    };
    for (const [name, handler] of Object.entries(map)) {
      try { session.setActionHandler(name, handler); } catch { /* tidak didukung */ }
    }
  }
  native?.addListener('action', ({ action, position }) => actions[action]?.(position));

  audio.addEventListener('play', () => { wantPlay = true; syncState(); });
  audio.addEventListener('playing', () => { failures = 0; wantPlay = true; syncState(); });
  audio.addEventListener('pause', () => {
    // Saat ganti src atau lagu habis, event pause bukan berarti user menjeda
    if (audio.ended || audio.readyState === 0) return;
    wantPlay = false;
    syncState();
  });
  audio.addEventListener('timeupdate', () => syncPositionState(false));
  audio.addEventListener('durationchange', syncState);
  audio.addEventListener('seeked', syncState);
  audio.addEventListener('ended', () => next(true));
  audio.addEventListener('error', () => {
    if (!loadedId) return;
    failures++;
    loadedId = null;
    if (failures < 3 && wantPlay && index < queue.length - 1) {
      emit({ type: 'error', message: 'Gagal memutar, lanjut ke lagu berikutnya' });
      index++;
      load();
    } else {
      wantPlay = false;
      syncState();
      emit({ type: 'error', message: 'Gagal memutar. Cek server dan log backend.' });
    }
  });

  return {
    on: (fn) => listeners.push(fn),
    current,
    setQueue, jump, next: () => next(), previous, addToQueue, toggleShuffle, cycleRepeat, seek,
    toggle: () => (audio.paused ? play() : pause()),
    state: () => ({ queue, index, shuffle, repeat }),
  };
})();
