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
  settings: 'M3 17v2h6v-2zM3 5v2h10V5zm10 16v-2h8v-2h-8v-2h-2v6zM7 9v2H3v2h4v2h2V9zm14 4v-2H11v2zm-6-4h2V7h4V5h-4V3h-2z',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

let activeList = 'fav'; // 'fav' atau id playlist
let searchResults = [];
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

// ---------- Daftar lagu ----------
function renderList(list, tracks, { onPlay, extra = [], emptyText, currentIndex } = {}) {
  list.replaceChildren();
  if (!tracks.length) return list.append(el('li', 'empty', emptyText));
  const playingId = Player.current()?.videoId;
  tracks.forEach((track, i) => {
    const isCurrent = currentIndex != null ? i === currentIndex : track.videoId === playingId;
    const row = el('li', isCurrent ? 'track current' : 'track');
    const img = el('img');
    img.loading = 'lazy';
    img.alt = '';
    if (track.thumbnail) img.src = track.thumbnail;
    const meta = el('div', 'meta');
    meta.append(el('div', 'title', track.title),
      el('div', 'sub', [track.artist, track.duration].filter(Boolean).join(' • ')));
    const more = el('button', 'icon');
    more.innerHTML = icon('more');
    more.setAttribute('aria-label', 'Opsi lagu');
    more.onclick = (e) => { e.stopPropagation(); trackMenu(track, extra); };
    row.append(img, meta, more);
    row.onclick = () => onPlay(i);
    list.append(row);
  });
}

function renderSearch() {
  renderList($('searchList'), searchResults, {
    onPlay: (i) => Player.setQueue([searchResults[i]]), // radio dari lagu ini
    emptyText: Api.configured() ? 'Cari lagu favoritmu' : 'Atur server dulu lewat tombol Pengaturan',
  });
}

function renderQueue() {
  const { queue, index } = Player.state();
  renderList($('queueList'), queue, { onPlay: Player.jump, currentIndex: index, emptyText: 'Antrean masih kosong' });
}

function renderLibrary() {
  const playlist = library.playlists.find((p) => p.id === activeList);
  if (!playlist) activeList = 'fav';
  const tracks = playlist ? playlist.tracks : library.favorites;

  const chips = [{ id: 'fav', name: 'Favorit' }, ...library.playlists].map((p) => {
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
  $('playlistActions').replaceChildren(...actions);

  const extra = playlist ? [['Hapus dari playlist ini', (track) => {
    playlist.tracks = playlist.tracks.filter((t) => t.videoId !== track.videoId);
    Library.save();
    renderLibrary();
  }]] : [];
  renderList($('libraryList'), tracks, {
    onPlay: (i) => Player.setQueue(tracks, i),
    extra,
    emptyText: 'Belum ada lagu. Tambahkan lewat tombol ⋮ pada lagu.',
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
  $(id).hidden = false;
  history.pushState({ overlay: id }, '');
}
function hideOverlays() {
  $('settings').hidden = true;
  $('sheet').hidden = true;
}
function closeOverlay() {
  if ($('settings').hidden && $('sheet').hidden) return;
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

function renderPlayer() {
  const track = Player.current();
  const { shuffle, repeat } = Player.state();
  if (track) {
    $('npTitle').textContent = track.title;
    $('npArtist').textContent = track.artist || '';
    if (track.thumbnail) $('npArt').src = track.thumbnail;
  }
  const favorite = track && Library.isFavorite(track.videoId);
  $('favBtn').innerHTML = icon(favorite ? 'heart' : 'heartOutline');
  $('favBtn').classList.toggle('on', Boolean(favorite));
  $('shuffleBtn').classList.toggle('on', shuffle);
  $('repeatBtn').classList.toggle('on', repeat !== 'off');
  $('repeatBtn').classList.toggle('one', repeat === 'one');
}

function renderPlayButton(loading = false) {
  $('playBtn').classList.toggle('loading', loading);
  $('playBtn').innerHTML = icon(audio.paused ? 'play' : 'pause');
}

function renderTime() {
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  if (!seeking) {
    const ratio = duration ? audio.currentTime / duration : 0;
    $('seek').value = Math.round(ratio * 1000);
    $('seek').style.setProperty('--p', `${ratio * 100}%`);
    $('timeNow').textContent = formatTime(audio.currentTime);
  }
  $('timeTotal').textContent = formatTime(duration);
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
$('searchForm').onsubmit = async (e) => {
  e.preventDefault();
  const q = $('searchInput').value.trim();
  if (!q) return;
  $('searchInput').blur();
  const seq = ++searchSeq;
  $('searchList').replaceChildren(el('li', 'empty', 'Mencari…'));
  try {
    const { results } = await Api.get('/search', { q });
    if (seq !== searchSeq) return;
    searchResults = results;
    if (!results.length) return $('searchList').replaceChildren(el('li', 'empty', 'Tidak ada hasil'));
    renderSearch();
  } catch (err) {
    if (seq !== searchSeq) return;
    $('searchList').replaceChildren(el('li', 'empty', err.message));
  }
};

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

$('seek').addEventListener('input', () => {
  seeking = true;
  $('seek').style.setProperty('--p', `${$('seek').value / 10}%`);
  if (Number.isFinite(audio.duration)) $('timeNow').textContent = formatTime(($('seek').value / 1000) * audio.duration);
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
    renderSearch();
    renderLibrary();
    loadLyrics();
  }
});

// ---------- Mulai ----------
$('openSettings').innerHTML = icon('settings');
$('prevBtn').innerHTML = icon('prev');
$('nextBtn').innerHTML = icon('next');
$('shuffleBtn').innerHTML = icon('shuffle');
$('repeatBtn').innerHTML = icon('repeat');
renderPlayButton();
renderPlayer();
renderSearch();
renderQueue();
renderLibrary();
