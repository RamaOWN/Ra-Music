'use strict';
// Tampilan

const $ = (id) => document.getElementById(id);

const ICONS = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
  next: 'M6 18l8.5-6L6 6zM16 6h2v12h-2z',
  prev: 'M6 6h2v12H6zm3.5 6l8.5 6V6z',
  shuffle: 'M10.6 9.2L5.4 4 4 5.4l5.2 5.2zM14.5 4l2 2L4 18.6 5.4 20 18 7.5l2 2V4zm.3 9.4l-1.4 1.4 3.1 3.1-2 2.1H20v-5.5l-2 2z',
  repeat: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z',
  heart: 'M12 21l-1.5-1.3C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.5 11.2z',
  heartOutline: 'M16.5 3c-1.7 0-3.4.8-4.5 2.1C10.9 3.8 9.2 3 7.500 3 4.4 3 2 5.4 2 8.5c0 3.8 3.4 6.9 8.500 11.2L12 21l1.5-1.3C18.6 15.4 22 12.3 22 8.5 22 5.4 19.6 3 16.5 3zm-4.4 15.1h-.2C7.1 13.8 4 11 4 8.500 4 6.5 5.5 5 7.5 5c1.5 0 3 1 3.6 2.4h1.8C13.5 6 15 5 16.5 5c2 0 3.5 1.5 3.5 3.500 0 2.500-3.100 5.300-7.900 9.600z',
  more: 'M12 8a2 2 0 100-4 2 2 0 000 4zm0 2a2 2 0 100 4 2 2 0 000-4zm0 6a2 2 0 100 4 2 2 0 000-4z',
  download: 'M19 9h-4V3H9v6H5l7 7zM5 18v2h14v-2z',
  downloaded: 'M12 2a10 10 0 100 20 10 10 0 000-20zm-2 15l-5-5 1.4-1.4 3.6 3.6 7.6-7.6L19 8z',
  down: 'M7.4 8.6L12 13.2l4.6-4.6L18 10l-6 6-6-6z',
  settings: 'M3 17v2h6v-2zM3 5v2h10V5zm10 16v-2h8v-2h-8v-2h-2v6zM7 9v2H3v2h4v2h2V9zm14 4v-2H11v2zm-6-4h2V7h4V5h-4V3h-2z',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

const GENRES = [
  { name: 'Pop Indonesia', tag: 'Hits lokal & romantis', cls: 'genre-pop', icon: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' },
  { name: 'Indie', tag: 'Santai & alternatif', cls: 'genre-indie', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z' },
  { name: 'Lo-Fi', tag: 'Fokus, chill & malam', cls: 'genre-lofi', icon: 'M4 13a8 8 0 0 1 16 0M4 13v4a2 2 0 0 0 2 2h1v-6H4Zm16 0v4a2 2 0 0 1-2 2h-1v-6h3Z' },
  { name: 'Barat Hits', tag: 'Pop global terkini', cls: 'genre-barat', icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20' },
  { name: 'Jazz', tag: 'Hangat & klasik', cls: 'genre-jazz', icon: 'M9 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM9 16V4l9 2v4l-9-2' },
  { name: 'Rock', tag: 'Energi & gitar', cls: 'genre-rock', icon: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z' },
];

let activeList = 'fav'; // 'fav', 'dl' (unduhan), atau id playlist
let searchResults = [];
let searchState = 'idle'; // 'idle' | 'typing' | 'loading' | 'results' | 'empty' | 'error'
let searchError = '';
let lastSearchQuery = '';
let lyrics = { id: null, synced: null, line: -1 };
let seeking = false;
let toastTimer;

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3000);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text; // textContent: aman dari HTML injection
  return node;
}

const formatTime = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

// ---------- Unduhan ----------
const percent = (ratio) => (ratio ? `${Math.round(ratio * 100)}%` : '…');

function paintDownloadState(node) {
  const { id } = node.dataset;
  if (Downloads.has(id)) node.innerHTML = icon('downloaded');
  else node.textContent = Downloads.progress(id) == null ? '' : `Mengunduh ${percent(Downloads.progress(id))} `;
}

function renderDownloadButton() {
  const button = $('fullDlBtn');
  const id = Player.current()?.videoId;
  const ratio = id ? Downloads.progress(id) : undefined;
  const done = Boolean(id) && Downloads.has(id);
  if (ratio != null) button.textContent = percent(ratio);
  else button.innerHTML = icon(done ? 'downloaded' : 'download');
  button.setAttribute('aria-label', done ? 'Hapus unduhan' : ratio != null ? 'Batalkan unduhan' : 'Unduh');
}

function downloadOption(track) {
  const id = track.videoId;
  if (Downloads.has(id)) return ['Hapus unduhan', () => Downloads.remove(id)];
  if (Downloads.progress(id) != null) return ['Batalkan unduhan', () => Downloads.cancel(id)];
  return ['Unduh', () => Downloads.add(track)];
}

// ---------- Daftar lagu ----------
function renderList(list, tracks, { onPlay, extra = [], emptyText, currentIndex, showPlayCount = false } = {}) {
  list.replaceChildren();
  if (!tracks.length) return list.append(el('li', 'empty', emptyText));
  const playingId = Player.current()?.videoId;
  tracks.forEach((track, i) => {
    const isCurrent = currentIndex != null ? i === currentIndex : track.videoId === playingId;
    const row = el('li', isCurrent ? 'track current' : 'track');
    const img = el('img');
    img.loading = 'lazy';
    img.alt = '';
    img.onerror = () => {
      if (!img.src.endsWith('img/default-cover.png')) img.src = 'img/default-cover.png';
    };
    const art = Downloads.art(track.videoId) || track.thumbnail || 'img/default-cover.png';
    img.src = art;
    const meta = el('div', 'meta');
    const sub = el('div', 'sub');
    const state = el('span', 'dl-state');
    state.dataset.id = track.videoId;
    paintDownloadState(state);
    sub.append(state, [track.artist, track.duration].filter(Boolean).join(' • '));
    meta.append(el('div', 'title', track.title), sub);
    const more = el('button', 'icon');
    more.innerHTML = icon('more');
    more.setAttribute('aria-label', 'Opsi lagu');
    more.onclick = (e) => { e.stopPropagation(); trackMenu(track, extra); };
    row.append(img, meta);
    if (showPlayCount && track.playCount > 0) {
      row.append(el('span', 'play-count', `${track.playCount}×`));
    }
    row.append(more);
    row.onclick = () => onPlay(i);
    list.append(row);
  });
}

function renderGenres() {
  $('genreGrid').replaceChildren(...GENRES.map((genre) => {
    const card = el('button', `genre-card ${genre.cls}`);
    card.type = 'button';
    card.setAttribute('aria-label', `Jelajahi genre ${genre.name}`);
    const title = el('span', 'genre-title', genre.name);
    const tag = el('span', 'genre-tag', genre.tag);
    const ornament = el('span', 'genre-icon');
    ornament.setAttribute('aria-hidden', 'true');
    ornament.innerHTML = `<svg viewBox="0 0 24 24"><path d="${genre.icon}"/></svg>`;
    card.append(title, tag, ornament);
    card.onclick = () => {
      $('searchInput').value = genre.name;
      runSearch(genre.name);
    };
    return card;
  }));
}

function renderFrequent() {
  const frequent = PlayHistory.top(8);
  const section = $('frequentSection');
  if (!frequent.length) {
    section.hidden = true;
    $('frequentList').replaceChildren();
    return;
  }
  section.hidden = false;
  renderList($('frequentList'), frequent, {
    onPlay: (i) => Player.setQueue([frequent[i]]),
    showPlayCount: true,
  });
}

function renderSearch() {
  const q = $('searchInput').value.trim();
  const notice = $('searchNotice');
  if (!Api.configured()) {
    notice.textContent = 'Atur server dulu lewat tombol Pengaturan untuk mencari dan memutar lagu.';
    notice.hidden = false;
  } else {
    notice.hidden = true;
  }

  if (!q) {
    $('searchDiscover').hidden = false;
    $('searchList').hidden = true;
    renderFrequent();
    return;
  }

  $('searchDiscover').hidden = true;
  $('searchList').hidden = false;

  if (searchState === 'loading') {
    $('searchList').replaceChildren(el('li', 'empty', 'Mencari…'));
  } else if (searchState === 'error') {
    $('searchList').replaceChildren(el('li', 'empty', searchError));
  } else if (searchState === 'empty') {
    $('searchList').replaceChildren(el('li', 'empty', 'Tidak ada hasil'));
  } else if (searchState === 'results' || (searchState === 'typing' && lastSearchQuery === q && searchResults.length)) {
    renderList($('searchList'), searchResults, {
      onPlay: (i) => Player.setQueue([searchResults[i]]), // radio dari lagu ini
      emptyText: 'Tidak ada hasil',
    });
  } else {
    $('searchList').replaceChildren(el('li', 'empty', 'Tekan Cari untuk menampilkan hasil'));
  }
}

function renderQueue() {
  const { queue, index } = Player.state();
  renderList($('queueList'), queue, { onPlay: Player.jump, currentIndex: index, emptyText: 'Antrean masih kosong' });
}

function renderLibrary() {
  const playlist = library.playlists.find((p) => p.id === activeList);
  const offline = activeList === 'dl';
  if (!playlist && !offline) activeList = 'fav';
  const tracks = offline ? Downloads.list() : playlist ? playlist.tracks : library.favorites;

  const chips = [{ id: 'fav', name: 'Favorit' }, { id: 'dl', name: 'Unduhan' }, ...library.playlists].map((p) => {
    const chip = el('button', p.id === activeList ? 'active' : '', p.name);
    chip.onclick = () => { activeList = p.id; renderLibrary(); };
    return chip;
  });
  const add = el('button', '', '+ Playlist');
  add.onclick = () => {
    const name = prompt('Nama playlist baru')?.trim();
    if (name) { activeList = Library.createPlaylist(name).id; renderLibrary(); }
  };
  $('playlistChips').replaceChildren(...chips, add);

  const actions = [];
  if (tracks.length) {
    const playAll = el('button', '', 'Putar semua');
    playAll.onclick = () => Player.setQueue(tracks);
    actions.push(playAll);
  }
  if (playlist) {
    const remove = el('button', '', 'Hapus playlist');
    remove.onclick = () => {
      if (!confirm(`Hapus playlist "${playlist.name}"?`)) return;
      library.playlists.splice(library.playlists.indexOf(playlist), 1);
      Library.save();
      renderLibrary();
    };
    actions.push(remove);
  }
  if (offline && Downloads.count()) {
    actions.push(el('span', 'dl-info', `${Downloads.count()} lagu • ${(Downloads.bytes() / 1048576).toFixed(1)} MB`));
  }
  $('playlistActions').replaceChildren(...actions);

  const extra = playlist ? [['Hapus dari playlist ini', (track) => {
    playlist.tracks = playlist.tracks.filter((t) => t.videoId !== track.videoId);
    Library.save();
    renderLibrary();
  }]] : [];
  renderList($('libraryList'), tracks, {
    onPlay: (i) => Player.setQueue(tracks, i),
    extra,
    emptyText: offline ? 'Belum ada unduhan. Pilih "Unduh" di menu ⋮ pada lagu.' : 'Belum ada lagu. Tambahkan lewat tombol ⋮ pada lagu.',
  });
}

// ---------- Menu bawah ----------
function openSheet(title, options) {
  $('sheetTitle').textContent = title;
  $('sheetOptions').replaceChildren(...options.map(([label, action]) => {
    const button = el('button', '', label);
    button.onclick = () => { closeOverlay(); action(); };
    return button;
  }));
  showOverlay('sheet');
}

function trackMenu(track, extra) {
  openSheet(track.title, [
    ['Putar berikutnya', () => Player.addToQueue(track, true)],
    ['Tambah ke antrean', () => Player.addToQueue(track)],
    downloadOption(track),
    [Library.isFavorite(track.videoId) ? 'Hapus dari favorit' : 'Tambah ke favorit', () => toggleFavorite(track)],
    ...library.playlists.map((p) => [`Tambah ke "${p.name}"`, () => {
      Library.addTo(p, track);
      renderLibrary();
      toast(`Ditambahkan ke ${p.name}`);
    }]),
    ...extra.map(([label, fn]) => [label, () => fn(track)]),
  ]);
}

// Overlay memakai history agar tombol Back Android menutupnya
function showOverlay(id) {
  const overlay = $(id);
  overlay.hidden = false;
  overlay.classList.remove('is-closing');
  requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('is-open')));
  history.pushState({ overlay: id }, '');
}

function hideOverlays() {
  ['settings', 'sheet', 'expandedPlayer'].forEach((id) => {
    const overlay = $(id);
    if (overlay.hidden) return;
    overlay.classList.remove('is-open');
    overlay.classList.add('is-closing');
    window.setTimeout(() => {
      overlay.hidden = true;
      overlay.classList.remove('is-closing');
    }, 330);
  });
}

function closeOverlay() {
  if ($('settings').hidden && $('sheet').hidden && $('expandedPlayer').hidden) return;
  hideOverlays();
  history.back();
}
window.addEventListener('popstate', (e) => { if (!e.state?.overlay) hideOverlays(); });

// ---------- Player ----------
function toggleFavorite(track) {
  Library.toggleFavorite(track);
  renderPlayer();
  renderLibrary();
}

function openExpandedPlayer() {
  if (!Player.current()) return toast('Putar atau pilih lagu dulu');
  renderPlayer();
  renderTime();
  showOverlay('expandedPlayer');
}

function renderPlayer() {
  const track = Player.current();
  const { shuffle, repeat } = Player.state();
  if (track) {
    $('npTitle').textContent = track.title;
    $('npArtist').textContent = track.artist || '';
    $('fullTitle').textContent = track.title;
    $('fullArtist').textContent = track.artist || '';
    $('fullSource').textContent = track.album || track.artist || 'Musikku';
    const art = Downloads.art(track.videoId) || track.thumbnail;
    if (art) {
      $('npArt').src = art;
      $('fullArt').src = art;
      $('fullArt').hidden = false;
      $('fullArtFallback').hidden = true;
      // sampul jadi latar kabur di pemutar penuh
      $('expandedPlayer').style.setProperty('--art', `url(${JSON.stringify(art)})`);
    } else {
      $('expandedPlayer').style.removeProperty('--art');
      $('fullArt').removeAttribute('src');
      $('fullArt').hidden = true;
      $('fullArtFallback').hidden = false;
    }
  } else {
    $('fullSource').textContent = '';
  }
  const favorite = track && Library.isFavorite(track.videoId);
  $('favBtn').innerHTML = icon(favorite ? 'heart' : 'heartOutline');
  $('fullFavBtn').innerHTML = icon(favorite ? 'heart' : 'heartOutline');
  $('favBtn').classList.toggle('on', Boolean(favorite));
  $('fullFavBtn').classList.toggle('on', Boolean(favorite));
  $('shuffleBtn').classList.toggle('on', shuffle);
  $('fullShuffleBtn').classList.toggle('on', shuffle);
  $('repeatBtn').classList.toggle('on', repeat !== 'off');
  $('fullRepeatBtn').classList.toggle('on', repeat !== 'off');
  $('repeatBtn').classList.toggle('one', repeat === 'one');
  $('fullRepeatBtn').classList.toggle('one', repeat === 'one');
  renderDownloadButton();
}

function renderPlayButton(loading = false) {
  const name = audio.paused ? 'play' : 'pause';
  $('playBtn').classList.toggle('loading', loading);
  $('fullPlayBtn').classList.toggle('loading', loading);
  $('playBtn').innerHTML = icon(name);
  $('fullPlayBtn').innerHTML = icon(name);
}

function renderTime() {
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  const ratio = duration ? audio.currentTime / duration : 0;
  if (!seeking) {
    $('seek').value = Math.round(ratio * 1000);
    $('seek').style.setProperty('--p', `${ratio * 100}%`);
    $('timeNow').textContent = formatTime(audio.currentTime);
  }
  if (!fullSeeking) {
    $('fullSeek').value = Math.round(ratio * 1000);
    $('fullSeek').style.setProperty('--p', `${ratio * 100}%`);
    $('fullTimeNow').textContent = formatTime(audio.currentTime);
  }
  $('timeTotal').textContent = formatTime(duration);
  $('fullTimeTotal').textContent = formatTime(duration);
}

// ---------- Lirik ----------
async function loadLyrics() {
  const track = Player.current();
  if (!$('tab-lyrics').classList.contains('active')) return;
  const box = $('lyricsBox');
  if (!track) return box.replaceChildren(el('div', 'empty', 'Putar lagu untuk melihat lirik'));
  if (lyrics.id === track.videoId) return;
  lyrics = { id: track.videoId, synced: null, line: -1 };
  const id = track.videoId;
  box.replaceChildren(el('div', 'empty', 'Memuat lirik…'));
  $('tab-lyrics').scrollTop = 0;
  try {
    const data = await Api.get('/lyrics', { videoId: id });
    if (lyrics.id !== id) return;
    if (!data.available) return box.replaceChildren(el('div', 'empty', 'Lirik tidak tersedia'));
    lyrics.synced = data.synced;
    if (data.synced) {
      box.replaceChildren(...data.synced.map((line) => {
        const p = el('p', '', line.text);
        p.onclick = () => Player.seek(line.startMs / 1000);
        return p;
      }));
    } else {
      box.replaceChildren(document.createTextNode(data.lyrics));
    }
    if (data.source) box.append(el('small', '', data.source));
  } catch (err) {
    if (lyrics.id !== id) return;
    lyrics.id = null; // boleh dicoba lagi
    box.replaceChildren(el('div', 'empty', err.message));
  }
}

function highlightLyrics() {
  if (!lyrics.synced || lyrics.id !== Player.current()?.videoId) return;
  const ms = audio.currentTime * 1000;
  let line = -1;
  while (line + 1 < lyrics.synced.length && lyrics.synced[line + 1].startMs <= ms) line++;
  if (line === lyrics.line) return;
  const rows = $('lyricsBox').querySelectorAll('p');
  rows[lyrics.line]?.classList.remove('active');
  lyrics.line = line;
  rows[line]?.classList.add('active');
  if ($('tab-lyrics').classList.contains('active')) rows[line]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// ---------- Event ----------
document.querySelectorAll('nav button').forEach((button) => {
  button.onclick = () => {
    document.querySelectorAll('nav button, .tab').forEach((n) => n.classList.remove('active'));
    button.classList.add('active');
    $(`tab-${button.dataset.tab}`).classList.add('active');
    $('pageTitle').textContent = button.dataset.title;
    loadLyrics();
  };
});

let searchSeq = 0;

function resetSearchToDiscover() {
  searchSeq++;
  searchResults = [];
  lastSearchQuery = '';
  searchState = 'idle';
  searchError = '';
  renderSearch();
}

async function runSearch(rawQuery) {
  const q = rawQuery.trim();
  if (!q) return resetSearchToDiscover();
  $('searchInput').blur();
  const seq = ++searchSeq;
  lastSearchQuery = q;
  searchState = 'loading';
  searchError = '';
  renderSearch();
  try {
    const { results } = await Api.get('/search', { q });
    if (seq !== searchSeq) return;
    searchResults = results;
    searchState = results.length ? 'results' : 'empty';
    renderSearch();
  } catch (err) {
    if (seq !== searchSeq) return;
    searchResults = [];
    searchError = err.message;
    searchState = 'error';
    renderSearch();
  }
}

$('searchForm').onsubmit = (e) => {
  e.preventDefault();
  runSearch($('searchInput').value);
};

$('searchInput').addEventListener('input', () => {
  const q = $('searchInput').value.trim();
  if (!q) return resetSearchToDiscover();
  searchState = (lastSearchQuery === q && searchResults.length) ? 'results' : 'typing';
  renderSearch();
});

$('searchInput').addEventListener('search', () => {
  if (!$('searchInput').value.trim()) resetSearchToDiscover();
});

$('openSettings').onclick = () => {
  $('backendUrl').value = settings.url;
  $('apiKey').value = settings.key;
  $('settingsStatus').textContent = '';
  showOverlay('settings');
};
$('closeSettings').onclick = closeOverlay;
$('sheet').onclick = (e) => { if (e.target === $('sheet')) closeOverlay(); };
$('settingsForm').onsubmit = async (e) => {
  e.preventDefault();
  settings.url = $('backendUrl').value.trim().replace(/\/+$/, '');
  settings.key = $('apiKey').value.trim();
  Store.save('settings', settings);
  $('settingsStatus').textContent = 'Menghubungi server…';
  try {
    await Api.get('/search', { q: 'test', limit: 1 });
    $('settingsStatus').textContent = 'Tersambung ✓';
    renderSearch();
  } catch (err) {
    $('settingsStatus').textContent = `Gagal: ${err.message}`;
  }
};

$('playBtn').onclick = Player.toggle;
$('nextBtn').onclick = Player.next;
$('prevBtn').onclick = Player.previous;
$('shuffleBtn').onclick = Player.toggleShuffle;
$('repeatBtn').onclick = Player.cycleRepeat;
$('favBtn').onclick = () => Player.current() && toggleFavorite(Player.current());

$('player').addEventListener('click', (e) => {
  if (e.target.closest('button, input')) return;
  openExpandedPlayer();
});
$('player').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    openExpandedPlayer();
  }
});
$('closeExpandedPlayer').onclick = closeOverlay;
$('fullMore').onclick = () => {
  const track = Player.current();
  if (track) trackMenu(track, []);
};

$('fullDlBtn').onclick = () => {
  const track = Player.current();
  if (!track) return;
  if (Downloads.has(track.videoId) && !confirm(`Hapus unduhan "${track.title}"?`)) return;
  downloadOption(track)[1]();
};
$('fullFavBtn').onclick = () => Player.current() && toggleFavorite(Player.current());
$('fullPlayBtn').onclick = Player.toggle;
$('fullNextBtn').onclick = Player.next;
$('fullPrevBtn').onclick = Player.previous;
$('fullShuffleBtn').onclick = Player.toggleShuffle;
$('fullRepeatBtn').onclick = Player.cycleRepeat;

let fullSeeking = false;
$('fullSeek').addEventListener('input', () => {
  fullSeeking = true;
  const ratio = $('fullSeek').value / 1000;
  $('fullSeek').style.setProperty('--p', `${ratio * 100}%`);
  if (Number.isFinite(audio.duration)) $('fullTimeNow').textContent = formatTime(ratio * audio.duration);
});
$('fullSeek').addEventListener('change', () => {
  fullSeeking = false;
  Player.seek(($('fullSeek').value / 1000) * audio.duration);
  renderTime();
});

$('seek').addEventListener('input', () => {
  seeking = true;
  const ratio = $('seek').value / 1000;
  $('seek').style.setProperty('--p', `${ratio * 100}%`);
  if (Number.isFinite(audio.duration)) $('timeNow').textContent = formatTime(ratio * audio.duration);
});
$('seek').addEventListener('change', () => {
  seeking = false;
  Player.seek(($('seek').value / 1000) * audio.duration);
  renderTime();
});

audio.addEventListener('timeupdate', () => { renderTime(); highlightLyrics(); });
audio.addEventListener('durationchange', renderTime);
audio.addEventListener('emptied', () => { renderTime(); renderPlayButton(); });
audio.addEventListener('play', () => renderPlayButton(audio.readyState < 3));
audio.addEventListener('waiting', () => renderPlayButton(true));
audio.addEventListener('playing', () => renderPlayButton());
audio.addEventListener('pause', () => renderPlayButton());
audio.addEventListener('error', () => renderPlayButton());

Player.on((event) => {
  if (event.type === 'error') return toast(event.message);
  renderPlayer();
  renderQueue();
  if (event.type === 'track') {
    PlayHistory.record(Player.current());
    renderSearch();
    renderLibrary();
    loadLyrics();
  }
});

Downloads.on((event) => {
  if (event.type === 'error') return toast(event.message);
  if (event.type === 'done') return toast(`Tersimpan offline: ${event.track.title}`);
  if (event.type === 'progress') {
    document.querySelectorAll('.dl-state').forEach(paintDownloadState);
    return renderDownloadButton();
  }
  if (event.type === 'ready') { // tampilkan penanda & sampul offline
    renderSearch();
    renderQueue();
    renderLibrary();
  } else { // perbarui di tempat agar daftar tidak beranimasi ulang
    document.querySelectorAll('.dl-state').forEach(paintDownloadState);
    if (activeList === 'dl') renderLibrary();
  }
  renderPlayer();
});

// ---------- Mulai ----------
$('openSettings').innerHTML = icon('settings');
$('closeExpandedPlayer').innerHTML = icon('down');
$('prevBtn').innerHTML = icon('prev');
$('nextBtn').innerHTML = icon('next');
$('shuffleBtn').innerHTML = icon('shuffle');
$('repeatBtn').innerHTML = icon('repeat');
$('fullPrevBtn').innerHTML = icon('prev');
$('fullNextBtn').innerHTML = icon('next');
$('fullShuffleBtn').innerHTML = icon('shuffle');
$('fullRepeatBtn').innerHTML = icon('repeat');
$('fullMore').innerHTML = icon('more');
renderPlayButton();
renderPlayer();
renderGenres();
renderSearch();
renderQueue();
renderLibrary();

$('fullArt').addEventListener('error', () => {
  $('fullArt').hidden = true;
  $('fullArtFallback').hidden = false;
});
$('fullArt').addEventListener('load', () => {
  if ($('fullArt').naturalWidth > 0) {
    $('fullArt').hidden = false;
    $('fullArtFallback').hidden = true;
  }
});
