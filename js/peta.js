const D = window.BHUMI_DATA;
let map, landLayer, labelLayer, parcelLayer, baseLayer, currentBase = 'light';
let overlayOn = true, opacity = 0.85, saved = [];
const state = { tanah: true, label: true };

/* ---- Overlay: warnai ulang tile peta agar mirip pola BHUMI (oranye / hijau / biru) ---- */
const LandLayer = L.GridLayer.extend({
  createTile(coords, done) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const over = Math.max(0, coords.z - 18);
    const scale = Math.pow(2, over);
    const zx = Math.floor(coords.x / scale), zy = Math.floor(coords.y / scale), zz = Math.min(coords.z, 18);
    const s = 'abcd'[(zx + zy) % 4];
    img.onload = () => {
      try {
        const sw = 256 / scale, sx = (coords.x % scale) * sw, sy = (coords.y % scale) * sw;
        ctx.drawImage(img, sx, sy, sw, sw, 0, 0, 256, 256);
        const im = ctx.getImageData(0, 0, 256, 256), d = im.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const lum = (r + g + b) / 3;
          let o;
          if (lum >= 252) o = [125, 207, 133];
          else if (lum <= 224 || b > r + 10) o = [47, 105, 160];
          else o = [251, 190, 90];
          d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = 255;
        }
        ctx.putImageData(im, 0, 0);
      } catch (e) { /* CORS gagal: biarkan tile kosong */ }
      done(null, c);
    };
    img.onerror = () => done(null, c);
    img.src = `https://${s}.basemaps.cartocdn.com/light_nolabels/${zz}/${zx}/${zy}.png`;
    return c;
  }
});

const tileOpts = { updateWhenIdle: false, updateWhenZooming: true, keepBuffer: 4 };
const bases = {
  light: () => L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', { ...tileOpts, subdomains: '0123', maxNativeZoom: 20, maxZoom: 24 }),
  sat: () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { ...tileOpts, maxNativeZoom: 17, maxZoom: 24 }),
  osm: () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { ...tileOpts, maxNativeZoom: 17, maxZoom: 24 }),
  topo: () => L.tileLayer('https://mt{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}', { ...tileOpts, subdomains: '0123', maxNativeZoom: 19, maxZoom: 24 }),
  dark: () => L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', { ...tileOpts, subdomains: '0123', maxNativeZoom: 20, maxZoom: 24 })
};

map = L.map('map', {
  center: D.center, zoom: D.zoom, zoomControl: false, attributionControl: false, maxZoom: 24,
  zoomSnap: 0.1, zoomDelta: 1,
  preferCanvas: true, bounceAtZoomLimits: false, inertiaDeceleration: 3000
});
const canvasRenderer = L.canvas({ padding: 0.35 });
map.createPane('labels'); map.getPane('labels').style.zIndex = 450; map.getPane('labels').style.pointerEvents = 'none';
baseLayer = bases.light().addTo(map);
landLayer = L.layerGroup();
const GridLayer = L.GridLayer.extend({
  createTile() {
    const d = document.createElement('div');
    d.style.borderRight = '1px solid rgba(25, 118, 210, 0.45)';
    d.style.borderBottom = '1px solid rgba(25, 118, 210, 0.45)';
    d.style.boxSizing = 'border-box';
    return d;
  }
});
new GridLayer({ tileSize: 512, zIndex: 420, className: 'base-blue-grid', updateWhenIdle: false, updateWhenZooming: false }).addTo(map);
labelLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { ...tileOpts, pane: 'labels', maxNativeZoom: 18, maxZoom: 22 });

parcelLayer = L.geoJSON(D.parcel, {
  style: { color: '#e53935', weight: 2, fillColor: '#c9a227', fillOpacity: 0.8 },
  onEachFeature: (f, l) => l.on('click', e => { if (window.toolMode || document.body.classList.contains('pdf-mode')) return; L.DomEvent.stopPropagation(e); showInfo(f.properties); })
}).addTo(map);

map.on('mousemove', e => $('coord').textContent = e.latlng.lat.toFixed(5) + ', ' + e.latlng.lng.toFixed(5));
map.on('zoomend moveend', updateScale);
updateScale();
map.on('click', () => { $('info').classList.remove('on'); $('suggest').classList.remove('on'); });

function $(id) { return document.getElementById(id); }
function toggleEl(id) { $(id).classList.toggle('on'); }
function openModal(id) { $(id).classList.add('on'); }
function closeModal(id) { $(id).classList.remove('on'); }
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 2200); }

function updateScale() {
  const mpp = 156543.03392 * Math.cos(map.getCenter().lat * Math.PI / 180) / Math.pow(2, map.getZoom());
  const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  let m = nice[0]; for (const n of nice) if (n / mpp <= 80) m = n;
  $('scaleTxt').textContent = m >= 1000 ? (m / 1000) + ' km' : m + ' m';
}

/* ---- Panels ---- */
function openPanel(id) {
  const was = $(id).classList.contains('on');
  closePanels();
  if (!was) {
    $(id).classList.add('on');
    document.querySelectorAll('.rail-item[data-panel="' + id + '"]').forEach(b => b.classList.add('active'));
    if (id === 'panelMeja') renderMeja();
    if (id === 'panelKatalog') renderKatalog();
  }
}
function closePanels() {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('on'));
  document.querySelectorAll('.rail-item').forEach(b => b.classList.remove('active'));
}

function renderMeja() {
  const act = D.catalog.filter(l => state[l.id]);
  $('mejaBody').innerHTML = act.length ? act.map(l => `
    <div class="card"><h4>${l.name}</h4><p>${l.desc}</p>
      ${l.id === 'tanah' ? `<div class="row">Opasitas <input type="range" min="0.2" max="1" step="0.05" value="${opacity}" oninput="setOpacity(this.value)"></div>` : ''}
      ${l.legend.map(x => `<div class="lg"><i style="background:${x[0]}"></i>${x[1]}</div>`).join('')}
      <div style="margin-top:8px"><button class="btn ghost" onclick="setLayer('${l.id}',false)">Hapus</button></div>
    </div>`).join('') : '<div class="empty">Meja Kerja kosong.<br>Tambahkan data dari Katalog.</div>';
}
function renderKatalog() {
  $('katalogBody').innerHTML = D.catalog.map(l => `
    <div class="card"><h4>${l.name}</h4><p>${l.desc}</p>
      <button class="btn ${state[l.id] ? 'ghost' : ''}" onclick="setLayer('${l.id}',${!state[l.id]})">${state[l.id] ? 'Hapus dari Meja Kerja' : 'Tambah ke Meja Kerja'}</button>
    </div>`).join('');
}
function setLayer(id, on) {
  state[id] = on;
  if (id === 'tanah') { on ? (landLayer.addTo(map), parcelLayer.addTo(map)) : (map.removeLayer(landLayer), map.removeLayer(parcelLayer)); }
  if (id === 'label') { on ? labelLayer.addTo(map) : map.removeLayer(labelLayer); }
  renderMeja(); renderKatalog();
}
function setOpacity(v) { opacity = +v; if (landLayer.setOpacity) landLayer.setOpacity(opacity); }
function toggleOverlay() {
  overlayOn = !overlayOn;
  overlayOn ? landLayer.addTo(map) : map.removeLayer(landLayer);
  overlayOn ? parcelLayer.addTo(map) : map.removeLayer(parcelLayer);
  state.tanah = overlayOn;
  $('btnOverlay').classList.toggle('on', !overlayOn);
}

/* ---- Search ---- */
function matches(q) { q = q.trim().toLowerCase(); return q ? D.places.filter(p => p.name.toLowerCase().includes(q)) : []; }
$('q').addEventListener('input', e => {
  const m = matches(e.target.value), s = $('suggest');
  s.innerHTML = m.map((p, i) => `<div onclick="goPlace(${D.places.indexOf(p)})">${p.name}</div>`).join('') ||
    (e.target.value ? '<div>Lokasi tidak ditemukan<small>Coba: Bundaran HI, Monas, Bandung</small></div>' : '');
  s.classList.toggle('on', !!e.target.value);
});
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
function doSearch() { const m = matches($('q').value); if (m.length) goPlace(D.places.indexOf(m[0])); else toast('Lokasi tidak ditemukan'); }
function goPlace(i) { const p = D.places[i]; map.flyTo([p.lat, p.lng], p.zoom, { duration: 1.2 }); $('q').value = p.name; $('suggest').classList.remove('on'); }
function panelSearch(v) {
  const m = matches(v);
  $('cariRes').innerHTML = m.map(p => `<div class="res" onclick="goPlace(${D.places.indexOf(p)})">${p.name}</div>`).join('') || (v ? '<div class="empty">Tidak ditemukan</div>' : '');
}

/* ---- Info bidang & koleksi ---- */
let curProps = null;
function showInfo(p) {
  curProps = p;
  $('infoBody').innerHTML = '<table>' + Object.entries(p).map(([k, v]) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`).join('') + '</table>' +
    '<button class="btn" onclick="saveColl()">★ Simpan ke Koleksi</button>';
  $('info').classList.add('on');
}
function saveColl() { if (curProps && !saved.includes(curProps)) saved.push(curProps); toast('Disimpan ke Koleksi'); }
function showCollection() {
  openPanel('panelMeja');
  $('mejaBody').innerHTML = '<h4 style="font-size:13px;margin-bottom:8px">Koleksi</h4>' +
    (saved.length ? saved.map(s => `<div class="card"><h4>${s.NIB}</h4><p>${s['Tipe Hak']}</p></div>`).join('') : '<div class="empty">Belum ada koleksi.<br>Klik bidang di peta lalu simpan.</div>');
}

/* ---- Controls ---- */
function setBase(k, el) {
  map.removeLayer(baseLayer);
  const op = ($('bmOpRange') ? +$('bmOpRange').value : 100) / 100;
  baseLayer = bases[k]().addTo(map);
  baseLayer.setOpacity(op);
  baseLayer.bringToBack();
  currentBase = k;
  const baseBg = { light: '#e6f4ea', osm: '#f2efe9', topo: '#e8f0e8', sat: '#1b242c', dark: '#1b242c' };
  $('map').style.background = baseBg[k] || '#eef2f5';
  if (typeof bidangLayers !== 'undefined') {
    const fo = (k === 'light' || k === 'osm' || k === 'topo') ? 0.82 : 0.45;
    Object.values(bidangLayers).forEach(l => l.setStyle({ fillOpacity: fo }));
  }
  if (k !== 'light' && state.tanah) setLayer('tanah', false);
  document.querySelectorAll('.bm').forEach(b => b.classList.remove('on'));
  if (el) el.classList.add('on');
}
function setBasemapOpacity(val) {
  $('bmOpVal').textContent = val + '%';
  if (baseLayer && baseLayer.setOpacity) baseLayer.setOpacity(val / 100);
}
function toggle3D() { const on = $('mapWrapper').classList.toggle('mode-3d'); $('btn3d').classList.toggle('on', on); }
function resetView() { map.flyTo(D.center, D.zoom); }

/* ---- Lokasi Saya (High-Accuracy Live Geolocation) ---- */
let locWatchId = null;
let locMarker = null;
let locCircle = null;
let locLastFix = null;
let locFollowing = false;
let locHasFlown = false;
let locFallbackTried = false;

map.createPane('userLocation');
map.getPane('userLocation').style.zIndex = 650;

map.on('dragstart', () => {
  if (locWatchId !== null && locFollowing) {
    locFollowing = false;
    updateLocateBtn();
  }
});

function updateLocateBtn(loading = false) {
  const btn = $('btnLocate');
  if (!btn) return;
  btn.classList.toggle('loc-loading', loading);
  btn.classList.toggle('on', !loading && locWatchId !== null && locFollowing);
  btn.classList.toggle('loc-idle', !loading && locWatchId !== null && !locFollowing);
  btn.title = locWatchId === null
    ? 'Lokasi Saya'
    : (locFollowing ? 'Pelacakan aktif (klik untuk matikan)' : 'Pusatkan ke Lokasi Saya');
}

function formatAccuracy(acc) {
  if (!isFinite(acc)) return '-';
  return acc >= 1000 ? `${(acc / 1000).toFixed(2)} km` : `${Math.round(acc)} m`;
}

function smartLocateZoom(acc) {
  if (acc <= 20) return 19;
  if (acc <= 50) return 18;
  if (acc <= 150) return 17;
  if (acc <= 500) return 16;
  if (locCircle) {
    const z = map.getBoundsZoom(locCircle.getBounds(), false, [60, 60]);
    return Math.max(13, Math.min(16, z));
  }
  return 15;
}

function buildLocIcon(heading) {
  const hasHeading = typeof heading === 'number' && !isNaN(heading);
  const arrow = hasHeading
    ? `<span class="user-loc-heading" style="transform:rotate(${heading}deg)"></span>`
    : '';
  return L.divIcon({
    className: 'user-loc-icon',
    html: `<div class="user-loc-wrap"><span class="user-loc-pulse"></span>${arrow}<span class="user-loc-dot"></span></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -12]
  });
}

function buildLocPopup(lat, lng, acc) {
  const badge = acc <= 25
    ? '<span class="loc-badge hi">Sangat Akurat</span>'
    : acc <= 100
      ? '<span class="loc-badge mid">Akurat</span>'
      : '<span class="loc-badge lo">Perkiraan</span>';
  const coordStr = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  return `<div class="loc-pop">
    <div class="loc-pop-head"><b>Lokasi Anda</b>${badge}</div>
    <div class="loc-pop-row">Koordinat: <code>${coordStr}</code></div>
    <div class="loc-pop-row">Akurasi: <b>± ${formatAccuracy(acc)}</b></div>
    <div class="loc-pop-acts">
      <button type="button" class="loc-pop-copy" onclick="copyLocCoord('${coordStr}')">Salin</button>
      <button type="button" class="loc-pop-stop" onclick="stopLocate(true)">Matikan</button>
    </div>
  </div>`;
}

function copyLocCoord(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast('Koordinat disalin: ' + text), () => toast('Koordinat: ' + text));
  } else {
    toast('Koordinat: ' + text);
  }
}

function stopLocate(showMsg = false) {
  if (locWatchId !== null) {
    navigator.geolocation.clearWatch(locWatchId);
    locWatchId = null;
  }
  if (locMarker) { map.removeLayer(locMarker); locMarker = null; }
  if (locCircle) { map.removeLayer(locCircle); locCircle = null; }
  locLastFix = null;
  locFollowing = false;
  locHasFlown = false;
  locFallbackTried = false;
  updateLocateBtn(false);
  if (showMsg) toast('Pelacakan lokasi dimatikan');
}

function handleLocPosition(pos) {
  const { latitude: lat, longitude: lng, accuracy: acc, heading } = pos.coords;
  const now = Date.now();

  // Abaikan lonjakan bacaan kasar sesaat setelah kunci GPS yang jauh lebih akurat
  if (locLastFix && (now - locLastFix.time) < 15000 && locLastFix.acc <= 30 && acc > locLastFix.acc * 3) {
    return;
  }

  const prevFix = locLastFix;
  locLastFix = { lat, lng, acc, heading, time: now };
  const latlng = L.latLng(lat, lng);

  if (!locCircle) {
    locCircle = L.circle(latlng, {
      radius: Math.max(acc, 2),
      pane: 'userLocation',
      color: '#1a73e8',
      weight: 1.5,
      opacity: 0.45,
      fillColor: '#1a73e8',
      fillOpacity: 0.14,
      interactive: false
    }).addTo(map);
  } else {
    locCircle.setLatLng(latlng);
    locCircle.setRadius(Math.max(acc, 2));
  }

  if (!locMarker) {
    locMarker = L.marker(latlng, {
      icon: buildLocIcon(heading),
      pane: 'userLocation',
      zIndexOffset: 1000
    }).addTo(map);
    locMarker.bindPopup(buildLocPopup(lat, lng, acc), { maxWidth: 260 });
  } else {
    locMarker.setLatLng(latlng);
    if (!prevFix || prevFix.heading !== heading) locMarker.setIcon(buildLocIcon(heading));
    locMarker.setPopupContent(buildLocPopup(lat, lng, acc));
  }

  $('coord').textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  updateLocateBtn(false);

  if (!locHasFlown) {
    locHasFlown = true;
    map.flyTo(latlng, smartLocateZoom(acc), { duration: 1.1 });
    toast(`Lokasi ditemukan (± ${formatAccuracy(acc)})`);
  } else if (locFollowing) {
    const moved = prevFix ? latlng.distanceTo([prevFix.lat, prevFix.lng]) : 0;
    const improvedSignificantly = prevFix && prevFix.acc > 100 && acc <= 30;
    if (improvedSignificantly) {
      map.flyTo(latlng, smartLocateZoom(acc), { duration: 0.8 });
      toast(`Akurasi diperbarui (± ${formatAccuracy(acc)})`);
    } else if (moved >= 2) {
      map.panTo(latlng, { animate: true, duration: 0.5 });
    }
  }
}

function handleLocError(err) {
  // Jika mode akurasi tinggi timeout sebelum dapat posisi pertama, coba fallback jaringan sekali
  if (!locHasFlown && !locFallbackTried && (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE)) {
    locFallbackTried = true;
    if (locWatchId !== null) navigator.geolocation.clearWatch(locWatchId);
    toast('Sinyal GPS lemah, mencoba lokasi jaringan...');
    locWatchId = navigator.geolocation.watchPosition(handleLocPosition, handleLocError, {
      enableHighAccuracy: false,
      timeout: 12000,
      maximumAge: 30000
    });
    return;
  }

  stopLocate(false);
  if (err.code === err.PERMISSION_DENIED) {
    toast('Izin lokasi ditolak. Aktifkan izin lokasi di browser.');
  } else if (err.code === err.POSITION_UNAVAILABLE) {
    toast('Posisi tidak tersedia. Pastikan GPS/Layanan Lokasi aktif.');
  } else if (err.code === err.TIMEOUT) {
    toast('Waktu pencarian lokasi habis. Coba lagi.');
  } else {
    toast('Gagal mendapatkan lokasi.');
  }
}

function locate() {
  if (!navigator.geolocation) return toast('Geolokasi tidak didukung browser ini');
  if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    return toast('Lokasi Saya membutuhkan koneksi HTTPS atau localhost');
  }

  // Jika pelacakan sudah aktif: pusatkan kembali bila peta digeser, atau matikan bila sudah terpusat
  if (locWatchId !== null) {
    if (!locFollowing && locLastFix) {
      locFollowing = true;
      updateLocateBtn(false);
      map.flyTo([locLastFix.lat, locLastFix.lng], Math.max(map.getZoom(), smartLocateZoom(locLastFix.acc)), { duration: 0.8 });
      return;
    }
    return stopLocate(true);
  }

  locFollowing = true;
  locHasFlown = false;
  locFallbackTried = false;
  updateLocateBtn(true);
  toast('Mencari lokasi akurat...');

  locWatchId = navigator.geolocation.watchPosition(handleLocPosition, handleLocError, {
    enableHighAccuracy: true,
    timeout: 20000,
    maximumAge: 0
  });
}
function toggleDark() { document.body.classList.toggle('dark'); }
