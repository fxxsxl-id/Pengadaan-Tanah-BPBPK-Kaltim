/* Fitur-fitur BHUMI: Pengukuran, Digitasi, Radius, Analisis, Swaplotting, 3D, Atlas, Data Saya, Brankas, Koleksi, dll. */
window.toolMode = null;
const tmp = L.layerGroup().addTo(map);
const digitLayer = L.featureGroup().addTo(map);
const radiusLayer = L.featureGroup().addTo(map);
const analysisLayer = L.featureGroup().addTo(map);
const swapGroup = L.featureGroup().addTo(map);
const digits = [];
const userLayers = [];
let pts = [], curTool = null, digitId = 0;
let measureType = 'jarak', digitType = 'poligon', radiusM = 500, swapAngle = 0, swapCenter = null, tilt = 0;
let logged = localStorage.getItem('bhumi_login');
let collection = JSON.parse(localStorage.getItem('bhumi_koleksi') || '[]');
let vault = JSON.parse(localStorage.getItem('bhumi_brankas') || '[]');

/* ---------- Geometri ---------- */
const parcelLL = () => D.parcel.geometry.coordinates[0].map(c => L.latLng(c[1], c[0]));
const centroid = l => L.latLng(l.reduce((s, x) => s + x.lat, 0) / l.length, l.reduce((s, x) => s + x.lng, 0) / l.length);
function xy(ll, lat0) { const R = 6378137; return [R * ll.lng * Math.PI / 180 * Math.cos(lat0 * Math.PI / 180), R * ll.lat * Math.PI / 180]; }
function polyArea(l) { const p = l.map(x => xy(x, l[0].lat)); let a = 0; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return Math.abs(a) / 2; }
function pathLen(l, closed) { let t = 0; for (let i = 1; i < l.length; i++) t += map.distance(l[i - 1], l[i]); if (closed && l.length > 2) t += map.distance(l[l.length - 1], l[0]); return t; }
const fmtLen = m => m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m';
const fmtArea = a => (a >= 10000 ? (a / 10000).toFixed(2) + ' ha · ' : '') + Math.round(a).toLocaleString('id-ID') + ' m²';
function inPoly(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.lat > pt.lat) !== (b.lat > pt.lat) && pt.lng < (b.lng - a.lng) * (pt.lat - a.lat) / (b.lat - a.lat) + a.lng) c = !c; } return c; }
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); }
const save = () => { localStorage.setItem('bhumi_koleksi', JSON.stringify(collection)); localStorage.setItem('bhumi_brankas', JSON.stringify(vault)); };
const setOut = h => { const o = $('toolOut'); if (o) o.innerHTML = h; };

/* ---------- Engine alat gambar ---------- */
function startTool(m) { resetTool(); window.toolMode = m; map.getContainer().style.cursor = 'crosshair'; map.doubleClickZoom.disable(); }
function resetTool() { window.toolMode = null; pts = []; tmp.clearLayers(); map.getContainer().style.cursor = ''; map.doubleClickZoom.enable(); }
function showBar(t, h) { $('tbTitle').textContent = t; $('tbHint').textContent = h || ''; $('toolbar').classList.add('on'); }
function hideBar() { $('toolbar').classList.remove('on'); }
function cancelTool() { resetTool(); hideBar(); }
function closeTool() { cancelTool(); closePanels(); curTool = null; }

map.on('click', e => {
  const m = window.toolMode; if (!m) return;
  if (m === 'radius') return placeRadius(e.latlng);
  if (m === 'swap') { swapCenter = e.latlng; return drawSwap(); }
  pts.push(e.latlng);
  if (m === 'digit' && digitType === 'titik') return commitDigit();
  drawTemp(m === 'analisis' || (m === 'ukur' && measureType === 'luas') || (m === 'digit' && digitType === 'poligon'));
  if (m === 'ukur') {
    if (measureType === 'jarak') setOut('Jarak total<br><b>' + fmtLen(pathLen(pts)) + '</b><br>' + pts.length + ' titik');
    else setOut('Luas<br><b>' + (pts.length > 2 ? fmtArea(polyArea(pts)) : '-') + '</b><br>Keliling: ' + fmtLen(pathLen(pts, true)));
  }
});
map.on('dblclick', () => { if (window.toolMode && window.toolMode !== 'radius' && window.toolMode !== 'swap') { pts.pop(); finishShape(); } });

function drawTemp(closed) {
  tmp.clearLayers();
  pts.forEach(p => L.circleMarker(p, { radius: 4, color: '#1a73e8', fillColor: '#fff', fillOpacity: 1, weight: 2 }).addTo(tmp));
  if (pts.length > 1) closed && pts.length > 2 ? L.polygon(pts, { color: '#1a73e8', weight: 2, fillOpacity: .2 }).addTo(tmp) : L.polyline(pts, { color: '#1a73e8', weight: 3, dashArray: '6 6' }).addTo(tmp);
}
function finishShape() {
  const m = window.toolMode;
  if (m === 'digit') return commitDigit();
  if (m === 'analisis') { if (pts.length < 3) return toast('Minimal 3 titik'); doAnalysis(); }
  window.toolMode = null; map.getContainer().style.cursor = ''; map.doubleClickZoom.enable(); hideBar();
}

/* ---------- Digitasi ---------- */
function commitDigit() {
  let l, info;
  if (digitType === 'titik') { const p = pts[0]; l = L.marker(p); info = 'Koordinat: ' + p.lat.toFixed(6) + ', ' + p.lng.toFixed(6); }
  else if (digitType === 'garis') { if (pts.length < 2) return toast('Minimal 2 titik'); l = L.polyline(pts, { color: '#d81b60', weight: 3 }); info = 'Panjang: ' + fmtLen(pathLen(pts)); }
  else { if (pts.length < 3) return toast('Minimal 3 titik'); l = L.polygon(pts, { color: '#d81b60', weight: 2, fillOpacity: .25 }); info = 'Luas: ' + fmtArea(polyArea(pts)) + '<br>Keliling: ' + fmtLen(pathLen(pts, true)); }
  const id = ++digitId;
  l.bindPopup('<b>Objek ' + id + ' (' + digitType + ')</b><br>' + info);
  digitLayer.addLayer(l); digits.push({ id, type: digitType, layer: l, info });
  pts = []; tmp.clearLayers(); digitList();
}
function digitList() {
  const el = $('digitList'); if (!el) return;
  el.innerHTML = digits.length ? digits.map(d => `<div class="item"><div>Objek ${d.id} · ${d.type}<small>${d.info.replace(/<br>/g, ' | ')}</small></div><button class="btn ghost" onclick="delDigit(${d.id})">Hapus</button></div>`).join('') : '<div class="hint">Belum ada objek.</div>';
}
function delDigit(id) { const i = digits.findIndex(d => d.id === id); if (i < 0) return; digitLayer.removeLayer(digits[i].layer); digits.splice(i, 1); digitList(); }
const digitFC = () => ({ type: 'FeatureCollection', features: digits.map(d => d.layer.toGeoJSON()) });
function exportDigit() { if (!digits.length) return toast('Tidak ada objek'); download('digitasi.geojson', JSON.stringify(digitFC(), null, 1)); }
function saveVault() {
  if (!digits.length) return toast('Tidak ada objek');
  if (!logged) { toast('Masuk dulu untuk memakai Brankas'); return openModal('loginModal'); }
  vault.push({ name: 'Digitasi ' + new Date().toLocaleString('id-ID'), geojson: digitFC() }); save(); toast('Disimpan ke Brankas');
}

/* ---------- Radius ---------- */
function placeRadius(ll) {
  const c = L.circle(ll, { radius: radiusM, color: '#1a73e8', fillColor: '#1a73e8', fillOpacity: .12, weight: 2 }).addTo(radiusLayer);
  L.circleMarker(ll, { radius: 4, color: '#1a73e8', fillColor: '#fff', fillOpacity: 1 }).addTo(radiusLayer);
  c.bindPopup('Radius ' + fmtLen(radiusM) + '<br>Luas: ' + fmtArea(Math.PI * radiusM * radiusM));
  setOut('Radius <b>' + fmtLen(radiusM) + '</b><br>Luas area: ' + fmtArea(Math.PI * radiusM * radiusM) + '<br>Pusat: ' + ll.lat.toFixed(5) + ', ' + ll.lng.toFixed(5));
}

/* ---------- Analisis Spasial Area ---------- */
function doAnalysis() {
  analysisLayer.clearLayers();
  L.polygon(pts, { color: '#7b1fa2', weight: 2, fillOpacity: .2 }).addTo(analysisLayer);
  const c = centroid(pts), P = parcelLL();
  const hit = pts.some(p => inPoly(p, P)) || P.some(p => inPoly(p, pts)) || inPoly(c, P);
  tmp.clearLayers();
  setOut('Luas area<br><b>' + fmtArea(polyArea(pts)) + '</b><br>Keliling: ' + fmtLen(pathLen(pts, true)) + '<br>Titik pusat: ' + c.lat.toFixed(5) + ', ' + c.lng.toFixed(5) + '<br>Bidang terdaftar (contoh): <b>' + (hit ? 'Beririsan dengan ' + D.parcel.properties.NIB : 'Tidak beririsan') + '</b>');
}

/* ---------- Swaplotting (geser & putar salinan bidang) ---------- */
function drawSwap() {
  swapGroup.clearLayers(); if (!swapCenter) return;
  const P = parcelLL(), c = centroid(P), a = swapAngle * Math.PI / 180, k = 111320, cl = Math.cos(c.lat * Math.PI / 180);
  const out = P.map(p => { const dx = (p.lng - c.lng) * k * cl, dy = (p.lat - c.lat) * k; const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a); return L.latLng(swapCenter.lat + ry / k, swapCenter.lng + rx / (k * Math.cos(swapCenter.lat * Math.PI / 180))); });
  L.polygon(out, { color: '#7b1fa2', weight: 2, dashArray: '6 4', fillColor: '#ab47bc', fillOpacity: .35 }).addTo(swapGroup);
  setOut('Salinan bidang<br>Luas: <b>' + fmtArea(polyArea(out)) + '</b><br>Rotasi: ' + swapAngle + '°<br>Pusat: ' + swapCenter.lat.toFixed(5) + ', ' + swapCenter.lng.toFixed(5));
}

/* ---------- 3D Kadaster ---------- */
function setTilt(t) {
  tilt = +t; const w = $('mapWrapper'); w.classList.remove('mode-3d');
  w.style.transform = tilt ? `perspective(1100px) rotateX(${tilt}deg) scale(${1 + tilt / 110})` : '';
  $('btn3d').classList.toggle('on', !!tilt);
}
function toggle3D() { setTilt(tilt ? 0 : 35); const s = $('tiltR'); if (s) s.value = tilt; }

/* ---------- Atlas ---------- */
const ATLAS = [
  { n: 'Bundaran HI — Pola Bidang Tanah', lat: -6.19535, lng: 106.8227, z: 18, base: 'light', ov: true },
  { n: 'Bundaran HI — Citra Satelit', lat: -6.19535, lng: 106.8227, z: 18, base: 'sat', ov: false },
  { n: 'Kawasan Monas — Peta Jalan', lat: -6.1754, lng: 106.8272, z: 16, base: 'osm', ov: false },
  { n: 'Ibu Kota Nusantara (IKN) — Citra Satelit', lat: -0.973, lng: 116.709, z: 13, base: 'sat', ov: false },
  { n: 'Kota Bandung — Peta Terang', lat: -6.9175, lng: 107.6191, z: 14, base: 'light', ov: true },
  { n: 'Kota Surabaya — Peta Jalan', lat: -7.2575, lng: 112.7521, z: 14, base: 'osm', ov: false }
];
function applyAtlas(i) { const a = ATLAS[i]; setBase(a.base, document.querySelectorAll('.bm')[{ light: 0, osm: 1, sat: 2, topo: 3, dark: 4 }[a.base]]); setLayer('tanah', a.ov); map.flyTo([a.lat, a.lng], a.z); }

/* ---------- Data Saya ---------- */
function addUser(name, layer) {
  layer.addTo(map); userLayers.push({ id: Date.now() + Math.random(), name, layer });
  try { map.fitBounds(layer.getBounds(), { maxZoom: 17 }); } catch (e) { }
  if (curTool === 'data') refreshTool();
}
function onFile(ev) {
  const f = ev.target.files[0]; if (!f) return; const r = new FileReader();
  r.onload = () => {
    try {
      const ext = f.name.split('.').pop().toLowerCase(), t = r.result; let gj;
      if (ext === 'kml') gj = kmlToGeo(t);
      else if (ext === 'csv') gj = csvToGeo(t);
      else gj = JSON.parse(t);
      addUser(f.name, L.geoJSON(gj, { style: { color: '#00897b', weight: 2, fillOpacity: .3 }, pointToLayer: (p, ll) => L.circleMarker(ll, { radius: 6, color: '#fff', weight: 1.5, fillColor: '#00897b', fillOpacity: 1 }), onEachFeature: (ft, l) => { const pr = ft.properties || {}; const h = Object.keys(pr).map(k => '<b>' + k + '</b>: ' + pr[k]).join('<br>'); if (h) l.bindPopup(h); } }));
      toast('Data ditambahkan: ' + f.name);
    } catch (e) { toast('Berkas tidak valid / tidak didukung'); }
  };
  r.readAsText(f); ev.target.value = '';
}
function csvToGeo(t) {
  const L1 = t.trim().split(/\r?\n/), h = L1[0].split(',').map(s => s.trim().toLowerCase());
  const la = h.findIndex(x => ['lat', 'latitude', 'y'].includes(x)), lo = h.findIndex(x => ['lng', 'lon', 'long', 'longitude', 'x'].includes(x));
  if (la < 0 || lo < 0) throw 0;
  return { type: 'FeatureCollection', features: L1.slice(1).map(l => { const c = l.split(','); const p = {}; h.forEach((k, i) => p[k] = c[i]); return { type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: [+c[lo], +c[la]] } }; }).filter(f => !isNaN(f.geometry.coordinates[0])) };
}
function kmlToGeo(t) {
  const x = new DOMParser().parseFromString(t, 'text/xml'), fs = [];
  const pc = s => s.trim().split(/\s+/).map(v => v.split(',').map(Number)).map(a => [a[0], a[1]]);
  x.querySelectorAll('Placemark').forEach(pm => {
    const name = (pm.querySelector('name') || {}).textContent || '', pt = pm.querySelector('Point coordinates'), ls = pm.querySelector('LineString coordinates'), pg = pm.querySelector('Polygon outerBoundaryIs coordinates');
    let g = null; if (pt) g = { type: 'Point', coordinates: pc(pt.textContent)[0] }; else if (ls) g = { type: 'LineString', coordinates: pc(ls.textContent) }; else if (pg) g = { type: 'Polygon', coordinates: [pc(pg.textContent)] };
    if (g) fs.push({ type: 'Feature', properties: { name }, geometry: g });
  });
  return { type: 'FeatureCollection', features: fs };
}
function addWMS() {
  const u = $('wmsUrl').value.trim(), ly = $('wmsLayer').value.trim(); if (!u || !ly) return toast('Isi URL dan nama layer WMS');
  addUser('WMS: ' + ly, L.tileLayer.wms(u, { layers: ly, format: 'image/png', transparent: true }));
}
function userList() {
  return userLayers.length ? userLayers.map((u, i) => `<div class="item"><div>${u.name}</div><div><button class="btn ghost" onclick="zoomUser(${i})">Fokus</button> <button class="btn ghost" onclick="delUser(${i})">Hapus</button></div></div>`).join('') : '<div class="hint">Belum ada data.</div>';
}
function zoomUser(i) { try { map.fitBounds(userLayers[i].layer.getBounds(), { maxZoom: 17 }); } catch (e) { } }
function delUser(i) { map.removeLayer(userLayers[i].layer); userLayers.splice(i, 1); refreshTool(); }

/* ---------- Login, Koleksi, Brankas ---------- */
function loginToggle() {
  if (logged) { logged = null; localStorage.removeItem('bhumi_login'); $('masukBtn').textContent = 'Masuk'; toast('Anda telah keluar'); if (curTool === 'brankas') refreshTool(); }
  else openModal('loginModal');
}
function doLogin() {
  const v = document.querySelector('#loginModal input').value.trim() || 'Pengguna';
  logged = v; localStorage.setItem('bhumi_login', v); $('masukBtn').textContent = 'Keluar'; closeModal('loginModal'); toast('Masuk sebagai ' + v + ' (demo lokal)'); if (curTool === 'brankas') refreshTool();
}
if (logged) $('masukBtn').textContent = 'Keluar';
let curCenter = null, curLabel = null;
function saveColl() {
  if (!curProps) return; const c = curCenter || centroid(parcelLL()), label = curLabel || curProps.NIB;
  if (!collection.some(x => x.label === label)) collection.push({ label, props: curProps, lat: c.lat, lng: c.lng });
  save(); toast('Disimpan ke Koleksi');
}
function showCollection() { openTool('koleksi'); }
function delColl(i) { collection.splice(i, 1); save(); refreshTool(); }
function showVault(i) { addUser(vault[i].name, L.geoJSON(vault[i].geojson, { style: { color: '#d81b60' } })); }
function delVault(i) { vault.splice(i, 1); save(); refreshTool(); }

/* ---------- Definisi panel alat ---------- */
const TOOLS = {
  data: { title: 'Data Saya', render: () => `<p class="hint">Tambahkan data spasial sendiri ke atas peta. Didukung: GeoJSON, KML, CSV (kolom lat &amp; lng), dan layanan WMS. (Shapefile .zip belum didukung di versi ini.)</p>
    <button class="btn" onclick="$('fileIn').click()">Pilih Berkas</button><h5>Layanan WMS</h5>
    <input class="field" id="wmsUrl" placeholder="URL WMS, mis. https://.../wms"/><input class="field" id="wmsLayer" placeholder="Nama layer"/>
    <button class="btn ghost" onclick="addWMS()">Tambah WMS</button><h5>Data yang ditambahkan</h5>` + userList() },
  digit: { title: 'Digitasi', mode: 'digit', hint: 'Klik peta untuk menambah titik, dobel-klik / Selesai untuk menyimpan objek', render: () => `
    <div class="seg">${['titik', 'garis', 'poligon'].map(t => `<button class="${digitType === t ? 'on' : ''}" onclick="digitType='${t}';pts=[];tmp.clearLayers();this.parentNode.querySelectorAll('button').forEach(b=>b.classList.remove('on'));this.classList.add('on')">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
    <div class="btns"><button class="btn" onclick="exportDigit()">Ekspor GeoJSON</button><button class="btn ghost" onclick="saveVault()">Simpan ke Brankas</button></div><h5>Objek digitasi</h5><div id="digitList"></div>` },
  ukur: { title: 'Pengukuran', mode: 'ukur', hint: 'Klik peta untuk menambah titik, dobel-klik / Selesai untuk berhenti', render: () => `
    <div class="seg"><button class="${measureType === 'jarak' ? 'on' : ''}" onclick="setMeasure('jarak',this)">Jarak</button><button class="${measureType === 'luas' ? 'on' : ''}" onclick="setMeasure('luas',this)">Luas</button></div>
    <div class="out" id="toolOut">Klik titik pertama di peta.</div><button class="btn ghost" onclick="pts=[];tmp.clearLayers();startTool('ukur');setOut('Klik titik pertama di peta.')">Ulangi</button>` },
  radius: { title: 'Radius Aksesibilitas', mode: 'radius', hint: 'Klik peta untuk menaruh pusat radius', render: () => `
    <p class="hint">Hitung jangkauan area dalam radius tertentu dari suatu titik.</p>
    <div class="seg">${[250, 500, 1000, 2000].map(r => `<button class="${radiusM === r ? 'on' : ''}" onclick="radiusM=${r};$('radIn').value=${r};this.parentNode.querySelectorAll('button').forEach(b=>b.classList.remove('on'));this.classList.add('on')">${r >= 1000 ? r / 1000 + ' km' : r + ' m'}</button>`).join('')}</div>
    <input class="field" id="radIn" type="number" min="10" value="${radiusM}" oninput="radiusM=+this.value||500" placeholder="Radius (meter)"/>
    <div class="out" id="toolOut">Klik peta untuk membuat radius.</div><button class="btn ghost" onclick="radiusLayer.clearLayers()">Hapus radius</button>` },
  analisis: { title: 'Analisis Spasial Area', mode: 'analisis', hint: 'Gambar poligon area, lalu Selesai', render: () => `
    <p class="hint">Gambar poligon area yang ingin dianalisis. Hasil: luas, keliling, titik pusat, dan irisan dengan bidang terdaftar.</p>
    <div class="out" id="toolOut">Klik minimal 3 titik di peta.</div><button class="btn ghost" onclick="analysisLayer.clearLayers();startTool('analisis');setOut('Klik minimal 3 titik di peta.')">Ulangi</button>` },
  swap: { title: 'Swaplotting', mode: 'swap', hint: 'Klik peta untuk memindahkan salinan bidang terpilih', render: () => `
    <p class="hint">Geser dan putar salinan bentuk bidang ${D.parcel.properties.NIB} untuk simulasi penempatan lahan.</p>
    <label class="hint">Rotasi: <span id="angV">${swapAngle}</span>°</label>
    <input type="range" min="-180" max="180" value="${swapAngle}" style="width:100%" oninput="swapAngle=+this.value;$('angV').textContent=this.value;drawSwap()"/>
    <div class="out" id="toolOut">Klik peta untuk menaruh salinan bidang.</div><button class="btn ghost" onclick="swapGroup.clearLayers();swapCenter=null">Hapus</button>` },
  d3: { title: '3D Kadaster', render: () => `<p class="hint">Atur kemiringan kamera untuk melihat peta dalam tampilan 3D (simulasi perspektif).</p>
    <label class="hint">Kemiringan: <span id="tiltV">${tilt}</span>°</label>
    <input id="tiltR" type="range" min="0" max="60" value="${tilt}" style="width:100%" oninput="setTilt(this.value);$('tiltV').textContent=this.value"/>
    <div class="btns"><button class="btn ghost" onclick="setTilt(0);$('tiltR').value=0;$('tiltV').textContent=0">Kembali 2D</button></div>` },
  atlas: { title: 'Atlas', render: () => '<p class="hint">Peta tematik siap pakai. Klik untuk menuju lokasi dan tampilan.</p>' + ATLAS.map((a, i) => `<button class="menu-item" onclick="applyAtlas(${i})"><span>${a.n}</span><span>›</span></button>`).join('') },
  legenda: { title: 'Legenda', render: () => {
    const act = D.catalog.filter(l => state[l.id] && l.legend.length);
    return (act.length ? act.map(l => `<h5>${l.name}</h5>` + l.legend.map(x => `<div class="lg"><i style="background:${x[0]}"></i>${x[1]}</div>`).join('')).join('') : '<div class="hint">Tidak ada layer dengan legenda di Meja Kerja.</div>') +
      '<h5>Pola Ruang (ilustrasi)</h5><div class="pal">' + [['#ffeb3b', 'Perumahan'], ['#f44336', 'Perdagangan & jasa'], ['#9c27b0', 'Perkantoran'], ['#4caf50', 'RTH / hijau'], ['#2196f3', 'Badan air'], ['#795548', 'Industri'], ['#cddc39', 'Pertanian'], ['#9e9e9e', 'Infrastruktur']].map(x => `<div><i style="background:${x[0]}"></i>${x[1]}</div>`).join('') + '</div>'; } },
  brankas: { title: 'Brankas Elektronik', render: () => !logged ? '<div class="empty">Masuk dengan akun untuk memakai Brankas.<br><br><button class="btn" onclick="openModal(\'loginModal\')">Masuk</button></div>' :
    '<p class="hint">Masuk sebagai <b>' + logged + '</b>. Data disimpan di browser ini.</p>' + (vault.length ? vault.map((v, i) => `<div class="item"><div>${v.name}</div><div><button class="btn ghost" onclick="showVault(${i})">Tampil</button> <button class="btn ghost" onclick="delVault(${i})">Hapus</button></div></div>`).join('') : '<div class="hint">Brankas kosong. Simpan hasil Digitasi ke sini.</div>') },
  koleksi: { title: 'Koleksi', render: () => collection.length ? collection.map((c, i) => `<div class="item"><div>${c.label}<small>${c.props['Tipe Hak'] || c.props.Pemilik || c.props.PEMILIK || ''}</small></div><div><button class="btn ghost" onclick="map.flyTo([${c.lat},${c.lng}],18)">Lihat</button> <button class="btn ghost" onclick="delColl(${i})">Hapus</button></div></div>`).join('') : '<div class="empty">Belum ada koleksi.<br>Klik bidang di peta, lalu pilih Simpan ke Koleksi.</div>' },
  bantuan: { title: 'Bantuan', render: () => `<div class="hint"><b>Cari lokasi</b>: ketik nama tempat, koordinat (lat, lng), atau NIB.<br><br><b>Meja Kerja</b>: kelola layer aktif dan opasitas.<br><b>Katalog</b>: tambah layer ke peta.<br><b>Pengukuran / Digitasi / Radius / Analisis</b>: alat di menu; dobel-klik atau Selesai untuk mengakhiri.<br><b>Swaplotting</b>: simulasi menggeser dan memutar bidang.<br><b>Atlas</b>: pintasan peta tematik.<br><br>Data bidang pada tiruan ini bersifat contoh, bukan data resmi ATR/BPN.</div>` }
};
function setMeasure(t, el) { measureType = t; el.parentNode.querySelectorAll('button').forEach(b => b.classList.remove('on')); el.classList.add('on'); pts = []; tmp.clearLayers(); setOut('Klik titik pertama di peta.'); }
function openTool(n) {
  const t = TOOLS[n]; if (!t) return; resetTool(); hideBar(); closePanels(); curTool = n;
  $('alatTitle').textContent = t.title; $('alatBody').innerHTML = t.render(); $('panelAlat').classList.add('on');
  if (t.mode) { startTool(t.mode); showBar(t.title, t.hint); if (n === 'digit') digitList(); }
}
function refreshTool() { if (curTool && $('panelAlat').classList.contains('on')) { $('alatBody').innerHTML = TOOLS[curTool].render(); if (curTool === 'digit') digitList(); } }

/* ---------- Menu hamburger (Persis BHUMI) ---------- */
function toggleSidebarSwitch() {
  const sw = $('sidebarSwitch');
  const on = sw.classList.toggle('on');
  document.body.classList.toggle('no-rail', !on);
}
if (window.innerWidth <= 640) {
  document.body.classList.add('no-rail');
  const sw = $('sidebarSwitch');
  if (sw) sw.classList.remove('on');
}

const ICONS = {
  meja: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  cari: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.2" y2="16.2"/><line x1="8.5" y1="11" x2="13.5" y2="11"/><line x1="11" y1="8.5" x2="11" y2="13.5"/>',
  katalog: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  brankas: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  koleksi: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  ukur: '<path d="M3 8h18v8H3z"/><line x1="7" y1="8" x2="7" y2="12"/><line x1="11" y1="8" x2="11" y2="11"/><line x1="15" y1="8" x2="15" y2="12"/><line x1="19" y1="8" x2="19" y2="11"/>',
  digit: '<polygon points="12 2 19 9 12 16 5 9 12 2"/><circle cx="12" cy="9" r="1.5" fill="currentColor"/>',
  radius: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
  legenda: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>',
  rute: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  analisis: '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  swap: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><circle cx="12" cy="12" r="2.5"/>',
  layer: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="3" y1="15" x2="21" y2="15"/>',
  d3: '<rect x="3" y="8" width="11" height="11" rx="2"/><path d="M10 8V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/>',
  pdf: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>'
};

const MENU_GROUPS = [
  [
    ['Meja Kerja', 'p:panelMeja', 'meja'],
    ['Pencarian', 'p:panelCari', 'cari'],
    ['Katalog Data', 'layersModal', 'katalog']
  ],
  [
    ['Pengukuran', 'ukur', 'ukur'],
    ['Digitasi', 'digit', 'digit'],
    ['Buat Layer Baru', 'data', 'layer']
  ],
  [
    ['Cetak / Export PDF', 'pdf', 'pdf']
  ]
];

$('menuBody').innerHTML = MENU_GROUPS.map(grp =>
  `<div class="bhumi-group">` +
  grp.map(m => `<button class="menu-item" onclick="menuGo('${m[1]}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[m[2]]}</svg><span>${m[0]}</span></button>`).join('') +
  `</div>`
).join('');

function menuGo(k) {
  if (k === 'layersModal') { closePanels(); return openLayersModal(); }
  if (k.startsWith('p:')) { closePanels(); return openPanel(k.slice(2)); }
  if (k === 'rute') { closePanels(); return toast('Klik dua titik di Pengukuran untuk rute'); }
  if (k === 'dark') { toggleDark(); return; }
  openTool(k);
}

/* ---------- Pencarian: koordinat, NIB, dan geocoding online ---------- */
function addPlace(name, lat, lng, zoom) { let p = D.places.find(x => x.name === name); if (!p) { p = { name, lat, lng, zoom }; D.places.push(p); } return p; }
function matches(q) {
  q = q.trim(); if (!q) return [];
  const m = q.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return [addPlace('Koordinat ' + (+m[1]) + ', ' + (+m[2]), +m[1], +m[2], 18)];
  const ql = q.toLowerCase(), r = D.places.filter(p => p.name.toLowerCase().includes(ql));
  if (ql.startsWith('nib') || (ql.length > 2 && D.parcel.properties.NIB.toLowerCase().includes(ql))) { const c = centroid(parcelLL()); r.push(addPlace('NIB ' + D.parcel.properties.NIB, c.lat, c.lng, 18)); }
  return r;
}
async function geocode(q) {
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&q=' + encodeURIComponent(q));
    return (await r.json()).map(x => addPlace(x.display_name.split(',').slice(0, 3).join(','), +x.lat, +x.lon, 17));
  } catch (e) { return []; }
}
function doSearch() {
  const v = $('q').value, m = matches(v);
  if (m.length) return goPlace(D.places.indexOf(m[0]));
  if (!v.trim()) return;
  geocode(v).then(r => r.length ? goPlace(D.places.indexOf(r[0])) : toast('Lokasi tidak ditemukan'));
}
let gcTimer;
$('q').addEventListener('input', e => {
  clearTimeout(gcTimer); const v = e.target.value;
  if (!v.trim() || matches(v).length) return;
  gcTimer = setTimeout(async () => {
    const r = await geocode(v); if ($('q').value !== v || !r.length) return;
    $('suggest').innerHTML = r.map(p => `<div onclick="goPlace(${D.places.indexOf(p)})">${p.name}</div>`).join(''); $('suggest').classList.add('on');
  }, 500);
});

/* ---------- Meja Kerja (tampil/sembunyi + atur symbology persis BHUMI) ---------- */
const mejaLayers = {};
const mejaOpen = {};
const mejaSubTool = {};
const layerStyles = {};
const layerFilters = {};
const layerLabelsOn = {};

function toggleLayerLabels(id) {
  layerLabelsOn[id] = layerLabelsOn[id] === false ? true : false;
  updateParcelLabels();
  renderMeja();
}
function syncPdfIfOpen() {
  if (document.body.classList.contains('pdf-mode')) {
    syncPdfInsetLayers();
    updatePdfLiveInfo();
  }
}
function togglePdfMeja() {
  renderMeja();
  const on = $('panelMeja').classList.toggle('on');
  document.body.classList.toggle('pdf-meja-open', on);
  setTimeout(fitPdfSheet, 40);
}
const _closePanels = closePanels;
closePanels = function () {
  _closePanels();
  if (document.body.classList.contains('pdf-meja-open')) {
    document.body.classList.remove('pdf-meja-open');
    setTimeout(fitPdfSheet, 40);
  }
};

function toggleMejaDetail(id) {
  mejaOpen[id] = !mejaOpen[id];
  renderMeja();
}
function toggleMejaSub(id, tool) {
  mejaSubTool[id] = mejaSubTool[id] === tool ? null : tool;
  renderMeja();
}
function toggleMejaVis(id) {
  const next = !state[id];
  state[id] = next;
  if (bidangLayers[id]) {
    next ? bidangLayers[id].addTo(map) : map.removeLayer(bidangLayers[id]);
    updateParcelLabels();
  } else {
    _setLayer(id, next);
  }
  renderMeja();
  if (typeof renderLmCatalog === 'function') renderLmCatalog();
  syncPdfIfOpen();
}
function removeMejaLayer(id) {
  delete mejaLayers[id];
  delete mejaOpen[id];
  delete mejaSubTool[id];
  state[id] = false;
  if (bidangLayers[id]) {
    map.removeLayer(bidangLayers[id]);
    updateParcelLabels();
  } else {
    _setLayer(id, false);
  }
  renderMeja();
  if (typeof renderLmCatalog === 'function') renderLmCatalog();
  syncPdfIfOpen();
}
function zoomMejaLayer(id) {
  if (bidangLayers[id]) {
    const b = bidangLayers[id].getBounds();
    if (b.isValid()) map.fitBounds(b, getBidangFitOpts());
  } else {
    map.flyTo(D.center, D.zoom);
  }
}
function makePlangIcon(fill, stroke, weight, op) {
  const bw = Math.max(1, Math.min(3, weight || 1.5));
  return L.divIcon({
    className: '',
    html: `<div class="plang-sq" style="background:${fill};border:${bw}px solid ${stroke};opacity:${op ?? 1}"></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0]
  });
}
function applyBidangStyle(id) {
  const lyr = bidangLayers[id];
  const st = layerStyles[id];
  if (!lyr || !st) return;
  const q = (layerFilters[id] || '').trim().toLowerCase();
  let matched = 0, total = 0;
  lyr.eachLayer(l => {
    total++;
    const p = (l.feature && l.feature.properties) || {};
    const ok = !q || Object.values(p).join(' ').toLowerCase().includes(q);
    if (ok) matched++;
    if (l === selectedLayer) return;
    if (id === 'plang_bmn' && l.setIcon) {
      l.setIcon(makePlangIcon(st.fill, st.stroke, st.weight, ok ? st.fillOpacity : 0));
      if (l.setOpacity) l.setOpacity(ok ? 1 : 0);
      return;
    }
    if (l.setStyle) {
      l.setStyle(ok
        ? { color: st.stroke, weight: st.weight, opacity: Math.min(1, st.fillOpacity + 0.22), fillColor: st.fill, fillOpacity: st.fillOpacity }
        : { opacity: 0, fillOpacity: 0 }
      );
    }
  });
  const catItem = D.catalog.find(c => c.id === id);
  if (catItem) catItem.legend = [[st.fill, catItem.name.replace(/^Bidang Tanah — /, ''), st.stroke]];
  const cnt = $('fltCnt-' + id);
  if (cnt) cnt.textContent = q ? `${matched} dari ${total} bidang cocok` : `Total ${total} bidang`;
  if (typeof updateParcelLabels === 'function') updateParcelLabels();
}
function updateLayerSym(id, key, val) {
  if (!layerStyles[id]) return;
  layerStyles[id][key] = (key === 'weight' || key === 'fillOpacity') ? parseFloat(val) : val;
  applyBidangStyle(id);
  const sw = $('lgSw-' + id);
  if (sw) {
    sw.style.background = layerStyles[id].fill;
    sw.style.borderColor = layerStyles[id].stroke;
    sw.style.opacity = Math.max(0.25, layerStyles[id].fillOpacity);
  }
  const opTxt = $('opTxt-' + id);
  if (opTxt && key === 'fillOpacity') opTxt.textContent = Math.round(layerStyles[id].fillOpacity * 100) + '%';
  const wTxt = $('wTxt-' + id);
  if (wTxt && key === 'weight') wTxt.textContent = layerStyles[id].weight + ' px';
  syncPdfIfOpen();
}
function updateLayerFilter(id, val) {
  layerFilters[id] = val;
  applyBidangStyle(id);
  syncPdfIfOpen();
}
function clearAllMejaLayers() {
  Object.keys(mejaLayers).forEach(id => removeMejaLayer(id));
  while (userLayers.length) { map.removeLayer(userLayers[0].layer); userLayers.shift(); }
  renderMeja();
  toast('Semua layer dihapus');
}
function renderMeja() {
  const eyeOn = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const eyeOff = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  const chev = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>';
  const drag = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/></svg>';
  const icoTransp = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="11" height="11" rx="2" stroke-dasharray="3 2"/><rect x="10" y="10" width="11" height="11" rx="2"/></svg>';
  const icoSorot = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><circle cx="12" cy="12" r="2"/></svg>';
  const icoFilter = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>';
  const icoInfo = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
  const icoUbah = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
  const icoHapus = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';

  const list = D.catalog.filter(l => mejaLayers[l.id]);
  let h = list.map(l => {
    const isVis = Boolean(state[l.id]);
    const isOpen = Boolean(mejaOpen[l.id]);
    const sub = mejaSubTool[l.id];
    const isBidang = Boolean(bidangLayers[l.id]);
    const st = layerStyles[l.id] || { fill: '#fdbb4b', stroke: '#d97706', weight: 1.4, fillOpacity: opacity };

    let subHtml = '';
    if (sub === 'transp') {
      const pct = Math.round((isBidang ? st.fillOpacity : opacity) * 100);
      subHtml = `<div class="meja-subpanel">
        <div class="sym-row"><label>Transparansi</label><b id="opTxt-${l.id}">${pct}%</b></div>
        <div class="sym-row"><input type="range" min="0.1" max="1" step="0.05" value="${isBidang ? st.fillOpacity : opacity}" style="max-width:100%" oninput="${isBidang ? `updateLayerSym('${l.id}','fillOpacity',this.value)` : `setOpacity(this.value);$('opTxt-${l.id}').textContent=Math.round(this.value*100)+'%'`}"/></div>
      </div>`;
    } else if (sub === 'filter') {
      subHtml = `<div class="meja-subpanel">
        <input class="field" style="margin-bottom:4px" placeholder="Filter NIS, Pemilik, Alas Hak..." value="${(layerFilters[l.id] || '').replace(/"/g, '&quot;')}" oninput="updateLayerFilter('${l.id}',this.value)"/>
        <div id="fltCnt-${l.id}" style="font-size:10.5px;color:var(--muted)">Ketik kata kunci untuk menyaring bidang</div>
      </div>`;
    } else if (sub === 'info') {
      subHtml = `<div class="meja-subpanel"><b>${l.name}</b><div style="color:var(--muted);margin-top:3px">${l.desc}</div></div>`;
    } else if (sub === 'ubah' && isBidang) {
      subHtml = `<div class="meja-subpanel">
        <div class="sym-row"><label>Warna Isi</label><input type="color" value="${st.fill}" oninput="updateLayerSym('${l.id}','fill',this.value)"/></div>
        <div class="sym-row"><label>Warna Garis</label><input type="color" value="${st.stroke}" oninput="updateLayerSym('${l.id}','stroke',this.value)"/></div>
        <div class="sym-row"><label>Tebal Garis (<span id="wTxt-${l.id}">${st.weight} px</span>)</label><input type="range" min="0.5" max="5" step="0.5" value="${st.weight}" oninput="updateLayerSym('${l.id}','weight',this.value)"/></div>
      </div>`;
    }

    const legendHtml = (l.legend || []).map((x, idx) => {
      const bg = isBidang && idx === 0 ? st.fill : x[0];
      const bd = isBidang && idx === 0 ? st.stroke : (x[2] || x[0]);
      const op = isBidang && idx === 0 ? Math.max(0.25, st.fillOpacity) : 1;
      return `<div class="meja-lg-row"><span ${idx === 0 ? `id="lgSw-${l.id}"` : ''} class="meja-lg-box" style="background:${bg};border:2px solid ${bd};opacity:${op}"></span><span>${x[1]}</span></div>`;
    }).join('');

    return `
      <div class="meja-row">
        <div class="meja-row-top">
          <button class="meja-eye ${isVis ? '' : 'off'}" onclick="toggleMejaVis('${l.id}')" title="${isVis ? 'Sembunyikan layer' : 'Tampilkan layer'}">${isVis ? eyeOn : eyeOff}</button>
          <div class="meja-pill ${isOpen ? 'open' : ''}" onclick="toggleMejaDetail('${l.id}')">
            <span class="meja-name">${l.name}</span>
            <button class="meja-chev">${chev}</button>
          </div>
          <span class="meja-drag">${drag}</span>
        </div>
        <div class="meja-detail ${isOpen ? 'on' : ''}">
          <div class="meja-acts">
            <button class="meja-act ${sub === 'transp' ? 'on' : ''}" onclick="toggleMejaSub('${l.id}','transp')"><span class="meja-act-ico">${icoTransp}</span><span>Transp...</span></button>
            <button class="meja-act" onclick="zoomMejaLayer('${l.id}')"><span class="meja-act-ico">${icoSorot}</span><span>Sorot</span></button>
            ${isBidang ? `<button class="meja-act ${sub === 'filter' ? 'on' : ''}" onclick="toggleMejaSub('${l.id}','filter')"><span class="meja-act-ico">${icoFilter}</span><span>Filter</span></button>` : ''}
            <button class="meja-act ${sub === 'info' ? 'on' : ''}" onclick="toggleMejaSub('${l.id}','info')"><span class="meja-act-ico">${icoInfo}</span><span>Info</span></button>
            ${isBidang ? `<button class="meja-act ${sub === 'ubah' ? 'on' : ''}" onclick="toggleMejaSub('${l.id}','ubah')"><span class="meja-act-ico">${icoUbah}</span><span>Ubah</span></button>` : ''}
            <button class="meja-act" onclick="removeMejaLayer('${l.id}')"><span class="meja-act-ico">${icoHapus}</span><span>Hapus</span></button>
          </div>
          ${subHtml}
          ${legendHtml ? `<div class="meja-legend">${legendHtml}</div>` : ''}
          ${isBidang ? `<div class="meja-lbl-row" onclick="toggleLayerLabels('${l.id}')"><span>Tampilkan Label Bidang</span><div class="meja-sw ${layerLabelsOn[l.id] !== false ? 'on' : ''}"><span></span></div></div>` : ''}
        </div>
      </div>`;
  }).join('');

  h += userLayers.map((u, i) => `
    <div class="meja-row">
      <div class="meja-row-top">
        <button class="meja-eye" onclick="zoomUser(${i})">${eyeOn}</button>
        <div class="meja-pill" onclick="zoomUser(${i})"><span class="meja-name">${u.name}</span></div>
        <button class="btn ghost" onclick="delUser(${i});renderMeja()">Hapus</button>
      </div>
    </div>`).join('');

  if (digits.length) {
    h += `<div class="meja-row"><div class="meja-row-top"><span class="meja-eye">${eyeOn}</span><div class="meja-pill" onclick="openTool('digit')"><span class="meja-name">Digitasi (${digits.length} objek)</span></div><button class="btn ghost" onclick="openTool('digit')">Buka</button></div></div>`;
  }
  $('mejaBody').innerHTML = h || '<div class="empty">Meja Kerja kosong.<br>Tambahkan data dari Katalog Data.</div>';
}

/* ---------- Tautan: ?lat&lng&z ---------- */
(function () { const p = new URLSearchParams(location.search), la = parseFloat(p.get('lat')), lo = parseFloat(p.get('lng')); if (!isNaN(la) && !isNaN(lo)) map.setView([la, lo], parseInt(p.get('z')) || 17); })();

/* ---------- Data bidang tanah dari shapefile (KIPP 1A, SubWP 1B, IPA, Transmisi 1) ---------- */
const bidangLayers = {}, bidangIndex = [];
const BCOL = {
  kipp: { fill: '#fdbb4b', stroke: '#d97706' },
  subwp: { fill: '#60a5fa', stroke: '#1d4ed8' },
  ipa: { fill: '#34d399', stroke: '#047857' },
  transmisi: { fill: '#c084fc', stroke: '#7e22ce' },
  ipal_tpst: { fill: '#f472b6', stroke: '#be185d' },
  ipal_2: { fill: '#22d3ee', stroke: '#0e7490' },
  patok_kipp: { fill: '#ef4444', stroke: '#ffffff' },
  patok_subwp: { fill: '#0284c7', stroke: '#ffffff' },
  plang_bmn: { fill: '#00f5c4', stroke: '#000000' }
};
let selectedLayer = null, selectedLayerBaseStyle = null, selectedRing = null;
const selectedEdgeGroup = L.layerGroup().addTo(map);

function getMapScaleMeters() {
  const mpp = 156543.03392 * Math.cos(map.getCenter().lat * Math.PI / 180) / Math.pow(2, map.getZoom());
  const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
  let scaleM = nice[0];
  for (const n of nice) if (n / mpp <= 80) scaleM = n;
  return scaleM;
}

function isLabelScaleVisible() {
  return getMapScaleMeters() <= 50;
}

function isEdgeLengthScaleVisible() {
  return getMapScaleMeters() <= 10;
}

function isPointLabelScaleVisible() {
  return getMapScaleMeters() <= 5;
}

function updateSelectedEdges() {
  selectedEdgeGroup.clearLayers();
  if (!selectedRing || selectedRing.length < 2) return;
  const showLen = isEdgeLengthScaleVisible();
  for (let i = 0; i < selectedRing.length; i++) {
    const a = selectedRing[i], b = selectedRing[(i + 1) % selectedRing.length], d = map.distance(a, b);
    L.circleMarker(a, { radius: 4, color: '#dc2626', weight: 2, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(selectedEdgeGroup);
    if (!showLen || d < 1.5) continue;
    const p1 = map.latLngToLayerPoint(a), p2 = map.latLngToLayerPoint(b);
    let deg = Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI;
    if (deg > 90) deg -= 180;
    if (deg < -90) deg += 180;
    const txt = d >= 1000 ? (d / 1000).toFixed(2) + ' km' : d.toFixed(2) + ' m';
    L.marker([(a.lat + b.lat) / 2, (a.lng + b.lng) / 2], {
      icon: L.divIcon({ className: '', html: `<div class="edge-lbl" style="transform:translate(-50%,-120%) rotate(${deg.toFixed(1)}deg)">${txt}</div>`, iconSize: [0, 0], iconAnchor: [0, 0] }),
      interactive: false
    }).addTo(selectedEdgeGroup);
  }
}

function clearSelectedParcel() {
  if (selectedLayer && selectedLayerBaseStyle && selectedLayer.setStyle) {
    selectedLayer.setStyle(selectedLayerBaseStyle);
  }
  selectedLayer = null;
  selectedRing = null;
  infoHits = [];
  infoHitIdx = 0;
  selectedEdgeGroup.clearLayers();
  $('info').classList.remove('on');
}

function toggleInfoCollapse() {
  const b = $('infoBody');
  const col = b.classList.toggle('collapsed');
  $('infoToggleBtn').style.transform = col ? 'rotate(180deg)' : '';
}

function shareParcel() {
  const c = curCenter || map.getCenter();
  const u = location.origin + location.pathname + '?lat=' + c.lat.toFixed(6) + '&lng=' + c.lng.toFixed(6) + '&z=19';
  if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => toast('Tautan bidang disalin'));
  else prompt('Salin tautan:', u);
}

function analyzeParcel() {
  if (!curCenter) return;
  map.flyTo(curCenter, 19, { duration: 0.8 });
  toast('Analisis Bidang: ' + (curProps.Luas_M2 || curProps.Luas_m2 || curProps['Luas (m²)'] || '-') + ' m² · ' + (curProps.Alas_Hak || curProps.alas_hak || curProps.ALAS_HAK || curProps['Tipe Hak'] || '-'));
}

let infoHits = [], infoHitIdx = 0;

function pointInRingGroup(pt, rings) {
  if (!rings || !rings.length) return false;
  if (!inPoly(pt, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (inPoly(pt, rings[i])) return false;
  return true;
}
function pointInLayerPolygon(pt, layer) {
  if (!layer || !layer.getLatLngs) return false;
  const ll = layer.getLatLngs();
  if (!Array.isArray(ll) || !ll.length) return false;
  if ('lat' in ll[0]) return inPoly(pt, ll);
  if (Array.isArray(ll[0]) && ll[0].length && 'lat' in ll[0][0]) return pointInRingGroup(pt, ll);
  return ll.some(poly => Array.isArray(poly) && pointInRingGroup(pt, poly));
}
function findOverlappingPolygons(latlng, primaryLayer, primaryTitle) {
  const hits = [];
  const seen = new Set();
  if (primaryLayer && primaryLayer.feature) {
    hits.push({ title: primaryTitle, props: primaryLayer.feature.properties, layer: primaryLayer, latlng });
    seen.add(primaryLayer);
  }
  bidangIndex.forEach(x => {
    if (x.isPoint || !x.layer || seen.has(x.layer) || !state[x.id]) return;
    if (!x.bounds || !x.bounds.contains(latlng)) return;
    const flt = (layerFilters[x.id] || '').trim().toLowerCase();
    if (flt && !x.key.includes(flt)) return;
    if (pointInLayerPolygon(latlng, x.layer)) {
      seen.add(x.layer);
      hits.push({
        title: x.metaName || LAYER_NAMES[x.id] || x.id,
        props: (x.layer.feature && x.layer.feature.properties) || {},
        layer: x.layer,
        latlng
      });
    }
  });
  return hits;
}
function showAttrList(hits, idx = 0) {
  if (!hits || !hits.length) return;
  infoHits = hits;
  infoHitIdx = Math.max(0, Math.min(idx, hits.length - 1));
  const h = infoHits[infoHitIdx];
  showAttr(h.title, h.props, h.layer, h.latlng, true);
}
function stepInfoPage(delta) {
  const next = infoHitIdx + delta;
  if (next < 0 || next >= infoHits.length) return;
  infoHitIdx = next;
  const h = infoHits[infoHitIdx];
  showAttr(h.title, h.props, h.layer, h.latlng, true);
}

function showAttr(title, p, layer, latlng, fromPager = false) {
  if (!fromPager) {
    infoHits = [{ title, props: p, layer, latlng }];
    infoHitIdx = 0;
  }
  if (selectedLayer && selectedLayerBaseStyle && selectedLayer.setStyle) selectedLayer.setStyle(selectedLayerBaseStyle);
  selectedEdgeGroup.clearLayers();
  selectedLayer = layer;
  selectedLayerBaseStyle = layer.options ? { color: layer.options.color, weight: layer.options.weight, opacity: layer.options.opacity, fillColor: layer.options.fillColor, fillOpacity: layer.options.fillOpacity } : null;
  if (layer.setStyle) {
    layer.setStyle({ color: '#dc2626', weight: 3.5, opacity: 1, fillColor: '#ff7043', fillOpacity: 0.45 });
    if (layer.bringToFront) layer.bringToFront();
  }
  selectedRing = polyRing(layer);
  updateSelectedEdges();

  curProps = p;
  curCenter = latlng || (layer.getBounds ? layer.getBounds().getCenter() : layer.getLatLng());
  curLabel = title + ' · ' + (p.NIS || p.nis || p.NIB || (p.Nomor ? 'Nomor ' + p.Nomor : (p.Id ? 'Patok ' + p.Id : '-')));
  setPin(curCenter);

  $('infoCoord').textContent = curCenter.lat.toFixed(6) + ', ' + curCenter.lng.toFixed(6);
  $('infoTitle').textContent = title === 'Bidang Tanah' ? 'Bidang Tanah' : ((title.startsWith('Patok') || title.startsWith('Plang')) ? title : 'Bidang Tanah · ' + title);
  $('infoBody').classList.remove('collapsed');
  $('infoToggleBtn').style.transform = '';

  const rows = Object.entries(p).map(([k, v]) =>
    `<tr><td>${k.replace(/_/g, ' ')}</td><td>: ${v === '' || v == null ? '' : v}</td></tr>`
  ).join('');

  const totalPages = Math.max(1, infoHits.length);
  const curPage = infoHitIdx + 1;
  const gmUrl = `https://www.google.com/maps?q=${curCenter.lat.toFixed(6)},${curCenter.lng.toFixed(6)}`;
  $('infoBody').innerHTML = `
    <table class="info-attrs">${rows}</table>
    <button class="info-primary" onclick="analyzeParcel()">Analisis Bidang</button>
    <div class="info-actions">
      <a class="info-act-btn" href="${gmUrl}" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="1.8"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><circle cx="15" cy="11" r="2.2" fill="#2563eb" stroke="none"/></svg>
        Google Maps
      </a>
      <button class="info-act-btn" onclick="toast('Belum ada ulasan untuk bidang ini')">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><polygon points="5 5 6 7 8 7 6.5 8.5 7 10.5 5 9.5 3 10.5 3.5 8.5 2 7 4 7" fill="#f59e0b"/><line x1="11" y1="7" x2="21" y2="7" stroke="#f59e0b"/><polygon points="5 12 6 14 8 14 6.5 15.5 7 17.5 5 16.5 3 17.5 3.5 15.5 2 14 4 14" fill="#f59e0b"/><line x1="11" y1="14" x2="21" y2="14" stroke="#f59e0b"/><line x1="11" y1="20" x2="21" y2="20" stroke="#f59e0b"/></svg>
        Ulasan
      </button>
      <button class="info-act-btn" onclick="saveColl()">
        <svg viewBox="0 0 24 24" fill="none" stroke="#374151" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
        Favorit
      </button>
    </div>
    <div class="info-pager">
      <button type="button" onclick="stepInfoPage(-1)" ${curPage <= 1 ? 'disabled' : ''} title="Bidang sebelumnya">‹</button>
      <span>${curPage} dari ${totalPages}</span>
      <button type="button" onclick="stepInfoPage(1)" ${curPage >= totalPages ? 'disabled' : ''} title="Bidang berikutnya">›</button>
    </div>`;
  $('info').classList.add('on');
  requestAnimationFrame(() => panSelectedClearOfInfo(layer, curCenter));
}

function panSelectedClearOfInfo(layer, focusLL) {
  const infoEl = $('info');
  if (!infoEl || !infoEl.classList.contains('on')) return;
  const infoRect = infoEl.getBoundingClientRect();
  if (!infoRect.width || !infoRect.height) return;

  const mapRect = map.getContainer().getBoundingClientRect();
  const isMob = window.innerWidth <= 640;
  const topSafe = isMob ? 56 : 74;
  const bottomSafe = Math.max(topSafe + 32, (infoRect.top - mapRect.top) - 22);
  const leftSafe = document.body.classList.contains('no-rail') ? 14 : (isMob ? 58 : 82);
  const rightSafe = mapRect.width - (isMob ? 48 : 64);

  let fx1, fy1, fx2, fy2;
  if (layer && layer.getBounds && typeof layer.getBounds === 'function') {
    const b = layer.getBounds();
    if (!b.isValid()) return;
    const nw = map.latLngToContainerPoint(b.getNorthWest());
    const se = map.latLngToContainerPoint(b.getSouthEast());
    fx1 = Math.min(nw.x, se.x); fx2 = Math.max(nw.x, se.x);
    fy1 = Math.min(nw.y, se.y); fy2 = Math.max(nw.y, se.y);
  } else if (focusLL) {
    const pt = map.latLngToContainerPoint(focusLL);
    fx1 = pt.x - 24; fx2 = pt.x + 24;
    fy1 = pt.y - 24; fy2 = pt.y + 24;
  } else {
    return;
  }

  const infoLeft = (infoRect.left - mapRect.left) - 12;
  const infoRight = (infoRect.right - mapRect.left) + 12;
  const infoTop = (infoRect.top - mapRect.top) - 16;
  const infoBot = (infoRect.bottom - mapRect.top) + 12;

  const overlapsInfo = !(fx2 < infoLeft || fx1 > infoRight || fy2 < infoTop || fy1 > infoBot);
  const outSide = fx1 < leftSafe || fx2 > rightSafe || fy1 < topSafe || fy2 > mapRect.height - 16;
  if (!overlapsInfo && !outSide) return;

  let dx = 0, dy = 0;
  const availH = bottomSafe - topSafe;
  const featH = fy2 - fy1;

  if (overlapsInfo || fy2 > bottomSafe) {
    if (featH <= availH) {
      // Geser peta ke atas agar seluruh bidang berada rapi di atas popup informasi
      if (fy2 > bottomSafe) dy = fy2 - bottomSafe;
      if (fy1 - dy < topSafe) dy = fy1 - topSafe;
    } else {
      // Bidang lebih tinggi dari ruang atas popup: pusatkan bidang/titik klik di area terbuka di atas popup
      const focusPt = focusLL ? map.latLngToContainerPoint(focusLL) : { y: (fy1 + fy2) / 2 };
      const targetCenterY = (topSafe + bottomSafe) / 2;
      const desiredY = Math.min(Math.max(focusPt.y, fy1 + availH * 0.35), fy2 - availH * 0.25);
      dy = desiredY - targetCenterY;
    }
  } else if (fy1 < topSafe) {
    dy = fy1 - topSafe;
  }

  const availW = rightSafe - leftSafe;
  const featW = fx2 - fx1;
  if (featW <= availW) {
    if (fx1 < leftSafe) dx = fx1 - leftSafe;
    else if (fx2 > rightSafe) dx = fx2 - rightSafe;
  }

  if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
    map.panBy([Math.round(dx), Math.round(dy)], { animate: true, duration: 0.4 });
  }
}

function showInfo(p) {
  showAttr('Bidang Tanah', p, parcelLayer.getLayers()[0], centroid(parcelLL()));
}

function polyRing(l) {
  try {
    const rings = [];
    (function walk(a) {
      if (!Array.isArray(a) || !a.length) return;
      if ('lat' in a[0]) rings.push(a);
      else a.forEach(walk);
    })(l.getLatLngs());
    if (!rings.length) return null;
    let best = rings[0], bestA = 0;
    rings.forEach(r => {
      const a = r.length >= 3 ? polyArea(r) : 0;
      if (a > bestA) { bestA = a; best = r; }
    });
    return best;
  } catch (e) { return null; }
}
function segDistSq(px, py, ax, ay, bx, by) {
  let dx = bx - ax, dy = by - ay;
  if (dx !== 0 || dy !== 0) {
    const t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
    if (t > 1) { ax = bx; ay = by; }
    else if (t > 0) { ax += dx * t; ay += dy * t; }
  }
  dx = px - ax; dy = py - ay;
  return dx * dx + dy * dy;
}
function pointToPolyDist(lng, lat, ring) {
  let inside = false, minD2 = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.lat > lat) !== (b.lat > lat) && lng < (b.lng - a.lng) * (lat - a.lat) / (b.lat - a.lat) + a.lng) inside = !inside;
    const d2 = segDistSq(lng, lat, a.lng, a.lat, b.lng, b.lat);
    if (d2 < minD2) minD2 = d2;
  }
  return (inside ? 1 : -1) * Math.sqrt(minD2);
}
function polyVisualCenter(ring) {
  if (!ring || ring.length < 3) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of ring) {
    if (p.lng < minX) minX = p.lng; if (p.lng > maxX) maxX = p.lng;
    if (p.lat < minY) minY = p.lat; if (p.lat > maxY) maxY = p.lat;
  }
  const w = maxX - minX, h = maxY - minY, cellSize = Math.min(w, h);
  if (cellSize <= 0) return L.latLng((minY + maxY) / 2, (minX + maxX) / 2);
  const precision = cellSize / 40;
  const makeCell = (x, y, hs) => {
    const d = pointToPolyDist(x, y, ring);
    return { x, y, hs, d, max: d + hs * Math.SQRT2 };
  };
  const cells = [];
  const step = Math.max(cellSize / 4, precision);
  for (let x = minX; x < maxX; x += step) {
    for (let y = minY; y < maxY; y += step) {
      cells.push(makeCell(x + step / 2, y + step / 2, step / 2));
    }
  }
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j].lng * ring[i].lat - ring[i].lng * ring[j].lat;
    a += f; cx += (ring[j].lng + ring[i].lng) * f; cy += (ring[j].lat + ring[i].lat) * f;
  }
  let best = Math.abs(a) > 1e-12 ? makeCell(cx / (3 * a), cy / (3 * a), 0) : makeCell((minX + maxX) / 2, (minY + maxY) / 2, 0);
  const bboxCell = makeCell((minX + maxX) / 2, (minY + maxY) / 2, 0);
  if (bboxCell.d > best.d) best = bboxCell;

  let iter = 0;
  while (cells.length && iter++ < 220) {
    let bi = 0;
    for (let i = 1; i < cells.length; i++) if (cells[i].max > cells[bi].max) bi = i;
    const c = cells.splice(bi, 1)[0];
    if (c.d > best.d) best = c;
    if (c.max - best.d <= precision) continue;
    const hs = c.hs / 2;
    cells.push(makeCell(c.x - hs, c.y - hs, hs));
    cells.push(makeCell(c.x + hs, c.y - hs, hs));
    cells.push(makeCell(c.x - hs, c.y + hs, hs));
    cells.push(makeCell(c.x + hs, c.y + hs, hs));
  }
  return L.latLng(best.y, best.x);
}
function polyCenter(l, r) {
  r = r || polyRing(l);
  if (!r) return l.getBounds().getCenter();
  const vc = polyVisualCenter(r);
  if (vc && inPoly(vc, r)) return vc;
  return l.getBounds().getCenter();
}

const SquareMarker = L.CircleMarker.extend({
  _updatePath() {
    const r = this._renderer;
    if (!r) return;
    if (r._ctx) {
      if (!r._bounds || !r._bounds.intersects(this._pxBounds)) return;
      const p = this._point, s = this._radius;
      r._ctx.beginPath();
      r._ctx.rect(p.x - s, p.y - s, s * 2, s * 2);
      r._fillStroke(r._ctx, this);
    } else if (r._setPath) {
      const p = this._point, s = this._radius;
      r._setPath(this, `M${p.x - s},${p.y - s}h${s * 2}v${s * 2}h${-s * 2}z`);
    }
  }
});

function formatPointLabel(layerId, pid, fallbackName) {
  const num = (pid !== undefined && pid !== null) ? String(pid).trim() : '';
  if (layerId === 'plang_bmn') return num ? ('Plang BMN ' + num) : (fallbackName || 'Plang BMN');
  return num ? ('Patok BMN ' + num) : (fallbackName || 'Patok BMN');
}

map.createPane('patokPane');
map.getPane('patokPane').style.zIndex = 460;
map.createPane('plangPane');
map.getPane('plangPane').style.zIndex = 465;
const patokRenderer = L.svg({ pane: 'patokPane', padding: 0.35 });
const plangRenderer = L.svg({ pane: 'plangPane', padding: 0.35 });

let allBounds = null;
const bidangByUid = {};
(window.BIDANG || []).forEach(b => {
  const isPt = b.gtype === 'Point';
  const col = BCOL[b.id] || { fill: '#fdbb4b', stroke: '#1e9e55' };
  const ptPane = b.id === 'plang_bmn' ? 'plangPane' : 'patokPane';
  const ptRenderer = b.id === 'plang_bmn' ? plangRenderer : patokRenderer;
  let fIdx = 0;
  const lyr = L.geoJSON(b.geojson, {
    renderer: isPt ? ptRenderer : canvasRenderer,
    style: { color: col.stroke, weight: 1.4, fillColor: col.fill, fillOpacity: .78, smoothFactor: 1.2 },
    pointToLayer: isPt ? (f, ll) => (b.id === 'plang_bmn'
      ? new SquareMarker(ll, { pane: ptPane, renderer: ptRenderer, radius: 5, color: col.stroke, weight: 1.5, fillColor: col.fill, fillOpacity: 1 })
      : L.circleMarker(ll, { pane: ptPane, renderer: ptRenderer, radius: 4, color: col.stroke, weight: 1.5, fillColor: col.fill, fillOpacity: 0.95 })
    ) : undefined,
    onEachFeature: (f, l) => {
      const uid = b.id + '_' + (++fIdx);
      l.on('click', e => {
        if (window.toolMode || document.body.classList.contains('pdf-mode')) return;
        L.DomEvent.stopPropagation(e);
        if (!isPt) showAttrList(findOverlappingPolygons(e.latlng, l, b.name), 0);
        else showAttr(b.name, l.feature.properties, l, e.latlng);
      });
      const p = f.properties;
      let idxItem;
      if (isPt) {
        const ll = l.getLatLng();
        const pid = p.Nomor !== undefined && p.Nomor !== '' ? String(p.Nomor) : (p.Id !== undefined && p.Id !== '' ? String(p.Id) : '');
        const pNama = p.Nama || p.Name || '';
        const pSub = 'Tahun Terpasang: ' + (p.Tahun_Terpasang || p.Tahun || '2025') + (p.Keterangan ? ' · ' + p.Keterangan : '');
        const ptLabel = formatPointLabel(b.id, pid, pNama);
        idxItem = {
          id: b.id, isPoint: true, nis: pid ? 'P.' + pid : '', owner: pNama, luas: pSub, ptLabel,
          layer: l, metaName: b.name,
          ring: null, bounds: L.latLngBounds(ll, ll),
          label: pNama ? (b.name + ' · ' + pNama) : (b.name + (pid ? ' · Nomor ' + pid : '')),
          key: ('patok plang bmn ' + ptLabel + ' ' + b.name + ' nomor ' + pid + ' ' + Object.values(p).join(' ')).toLowerCase(),
          lat: ll.lat, lng: ll.lng
        };
      } else {
        const r = polyRing(l), c = polyCenter(l, r), bnd = l.getBounds();
        const nis = p.NIS || p.nis || '';
        const owner = p.Pemilik || p.PEMILIK || p.Menguasai || p.TEXTSTRING || '';
        const rawLuas = p.Luas_M2 || p.Luas_m2 || (r && r.length >= 3 ? Math.round(polyArea(r)) : '');
        const luas = rawLuas !== '' && !isNaN(Number(rawLuas)) ? Number(rawLuas).toLocaleString('id-ID') + ' m²' : (rawLuas ? rawLuas + ' m²' : '-');
        idxItem = { id: b.id, nis, owner, luas, layer: l, metaName: b.name, ring: r, bounds: bnd, label: b.name + ' · NIS ' + (nis || '-') + ' · ' + owner, key: Object.values(p).join(' ').toLowerCase(), lat: c.lat, lng: c.lng };
      }
      bidangIndex.push(idxItem);
      bidangByUid[uid.toLowerCase()] = { feature: f, layer: l, item: idxItem, meta: b, isPt };
    }
  });
  bidangLayers[b.id] = lyr; state[b.id] = true; mejaLayers[b.id] = true;
  layerStyles[b.id] = { fill: col.fill, stroke: col.stroke, weight: isPt ? 1.5 : 1.4, fillOpacity: isPt ? 0.95 : 0.78 };
  lyr.addTo(map);
  D.catalog.push({
    id: b.id,
    name: isPt ? b.name : ('Bidang Tanah — ' + b.name),
    desc: b.desc + ' (' + b.geojson.features.length + (isPt ? ' titik)' : ' bidang)'),
    legend: [[col.fill, b.name, col.stroke]]
  });
  allBounds = allBounds ? allBounds.extend(lyr.getBounds()) : L.latLngBounds(lyr.getBounds().getSouthWest(), lyr.getBounds().getNorthEast());
});
if (state.label) mejaLayers.label = true;
const _setLayer = setLayer;
setLayer = function (id, on) {
  if (on) mejaLayers[id] = true; else delete mejaLayers[id];
  if (bidangLayers[id]) { state[id] = on; on ? bidangLayers[id].addTo(map) : map.removeLayer(bidangLayers[id]); renderMeja(); renderKatalog(); updateParcelLabels(); return; }
  _setLayer(id, on);
};

/* ---------- Label NIS & Pemilik: muncul pada skala <= 50 m & selalu di dalam poligon ---------- */
const parcelLabelGroup = L.layerGroup().addTo(map);
function inPolyPx(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
function segIntersectsRect(ax, ay, bx, by, x1, y1, x2, y2) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  const checks = [[-dx, ax - x1], [dx, x2 - ax], [-dy, ay - y1], [dy, y2 - ay]];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return false; }
    else {
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
  }
  return t0 <= t1;
}
function rectInsidePolyPx(x1, y1, x2, y2, poly) {
  if (x2 <= x1 || y2 <= y1) return false;
  if (!inPolyPx(x1, y1, poly) || !inPolyPx(x2, y1, poly) || !inPolyPx(x2, y2, poly) || !inPolyPx(x1, y2, poly)) return false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if (segIntersectsRect(poly[j].x, poly[j].y, poly[i].x, poly[i].y, x1, y1, x2, y2)) return false;
  }
  return true;
}
function horizSpanAtY(y, refX, poly) {
  const xs = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y)) xs.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
  }
  xs.sort((u, v) => u - v);
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (refX >= xs[i] && refX <= xs[i + 1]) return [xs[i], xs[i + 1]];
  }
  return null;
}
function inscribedBoxForHeight(cx, cy, h, pad, poly) {
  const hh = h / 2 + pad;
  const sTop = horizSpanAtY(cy - hh, cx, poly);
  const sMid = horizSpanAtY(cy, cx, poly);
  const sBot = horizSpanAtY(cy + hh, cx, poly);
  if (!sTop || !sMid || !sBot) return null;
  const x1 = Math.max(sTop[0], sMid[0], sBot[0]) + pad;
  const x2 = Math.min(sTop[1], sMid[1], sBot[1]) - pad;
  let w = x2 - x1;
  if (w < 10) return null;
  const mx = (x1 + x2) / 2;
  // Jika sudut cekung poligon memotong kotak, persempit secara bertahap hingga 100% berada di dalam poligon
  if (!rectInsidePolyPx(mx - w / 2 - pad, cy - hh, mx + w / 2 + pad, cy + hh, poly)) {
    let lo = 0, hi = w;
    for (let k = 0; k < 7; k++) {
      const mid = (lo + hi) / 2;
      if (rectInsidePolyPx(mx - mid / 2 - pad, cy - hh, mx + mid / 2 + pad, cy + hh, poly)) lo = mid;
      else hi = mid;
    }
    w = lo;
  }
  if (w < 10) return null;
  return { cx: mx, cy, w: Math.min(Math.floor(w), 280) };
}
const _lblMeasureCtx = document.createElement('canvas').getContext('2d');
function measureLabelText(txt, px, weight = 600) {
  if (!txt) return 0;
  _lblMeasureCtx.font = `${weight} ${px}px Roboto, "Segoe UI", Arial, sans-serif`;
  return _lblMeasureCtx.measureText(txt).width;
}
function fitParcelLabelInside(x) {
  if (!x.ring || x.ring.length < 3) return null;
  const poly = x.ring.map(ll => map.latLngToLayerPoint(ll));
  const c0 = map.latLngToLayerPoint([x.lat, x.lng]);
  if (!inPolyPx(c0.x, c0.y, poly)) return null;

  // Hitung rentang vertikal pada x = c0.x agar dapat memilih posisi y paling lapang
  const ys = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.x > c0.x) !== (b.x > c0.x)) ys.push(a.y + (c0.x - a.x) * (b.y - a.y) / (b.x - a.x));
  }
  ys.sort((u, v) => u - v);
  let yMin = c0.y, yMax = c0.y;
  for (let i = 0; i + 1 < ys.length; i += 2) {
    if (c0.y >= ys[i] && c0.y <= ys[i + 1]) { yMin = ys[i]; yMax = ys[i + 1]; break; }
  }
  const cyCandidates = [c0.y];
  const yMid = (yMin + yMax) / 2;
  if (Math.abs(yMid - c0.y) > 3 && inPolyPx(c0.x, yMid, poly)) cyCandidates.push(yMid);

  const pad = 5;
  const nisTxt = x.nis ? String(x.nis).trim() : '';
  const ownerTxt = x.owner ? String(x.owner).trim() : '';

  const bestBoxForH = (h) => {
    let best = null;
    for (const cy of cyCandidates) {
      const b = inscribedBoxForHeight(c0.x, cy, h, pad, poly);
      if (b && (!best || b.w > best.w)) best = b;
    }
    return best;
  };

  // 1) Coba tampilkan NIS + Pemilik (Pemilik selalu utuh 1 baris tanpa enter/terpotong)
  if (ownerTxt) {
    const sizes = [[11, 9.5], [10, 8.5], [9, 7.5], [8, 7], [7.5, 6.5]];
    for (const [ns, os] of sizes) {
      const nisNeedW = nisTxt ? Math.ceil(measureLabelText(nisTxt, ns, 700)) + 4 : 0;
      const nisH = nisTxt ? Math.ceil(ns * 1.2) : 0;
      const ownLineH = Math.ceil(os * 1.25);
      const ownNeedW = Math.ceil(measureLabelText(ownerTxt, os, 600)) + 6;
      const reqW = Math.max(nisNeedW, ownNeedW);
      const h = nisH + ownLineH + 2;
      const box = bestBoxForH(h);
      if (!box || box.w < reqW) continue;
      if (rectInsidePolyPx(box.cx - reqW / 2 - 4, box.cy - h / 2 - 4, box.cx + reqW / 2 + 4, box.cy + h / 2 + 4, poly)) {
        return { cx: box.cx, cy: box.cy, w: reqW, h, nisSize: ns, ownerSize: os, showOwner: true };
      }
    }
  }

  // 2) Fallback: tampilkan NIS saja jika muat 100% di dalam poligon dengan margin aman
  if (nisTxt) {
    const nisSizes = [11, 10, 9, 8, 7, 6.5];
    for (const ns of nisSizes) {
      const h = Math.ceil(ns * 1.22) + 2;
      const nisNeedW = Math.ceil(measureLabelText(nisTxt, ns, 700)) + 4;
      const box = bestBoxForH(h);
      if (!box || box.w < nisNeedW) continue;
      const useW = Math.min(box.w, Math.max(nisNeedW, 14));
      if (rectInsidePolyPx(box.cx - useW / 2 - 4, box.cy - h / 2 - 4, box.cx + useW / 2 + 4, box.cy + h / 2 + 4, poly)) {
        return { cx: box.cx, cy: box.cy, w: useW, h, nisSize: ns, ownerSize: 0, showOwner: false };
      }
    }
  }
  return null;
}

function updateParcelLabels() {
  parcelLabelGroup.clearLayers();
  const showParcelLbl = isLabelScaleVisible();
  const showPointLbl = isPointLabelScaleVisible();
  if (!showParcelLbl && !showPointLbl) return;

  const vb = map.getBounds();
  const placed = [];

  if (showParcelLbl) {
    bidangIndex.forEach(x => {
      if (x.isPoint || !state[x.id] || layerLabelsOn[x.id] === false || (!x.nis && !x.owner)) return;
      if (!vb.intersects(x.bounds)) return;
      const flt = (layerFilters[x.id] || '').trim().toLowerCase();
      if (flt && !x.key.includes(flt)) return;

      const fit = fitParcelLabelInside(x);
      if (!fit) return;

      const box = { x1: fit.cx - fit.w / 2 - 1, y1: fit.cy - fit.h / 2 - 1, x2: fit.cx + fit.w / 2 + 1, y2: fit.cy + fit.h / 2 + 1 };
      if (placed.some(b => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2))) return;
      placed.push(box);

      const safeNis = x.nis ? String(x.nis).trim().replace(/</g, '&lt;') : '';
      const safeOwner = x.owner ? String(x.owner).trim().replace(/</g, '&lt;') : '';
      if (!safeNis && !(fit.showOwner && safeOwner)) return;
      const html = `<div class="parcel-lbl" style="width:${fit.w}px;max-height:${fit.h}px">` +
        (safeNis ? `<b style="font-size:${fit.nisSize}px">${safeNis}</b>` : '') +
        (fit.showOwner && safeOwner ? `<span style="font-size:${fit.ownerSize}px">${safeOwner}</span>` : '') +
        `</div>`;

      const ll = map.layerPointToLatLng([fit.cx, fit.cy]);
      L.marker(ll, {
        icon: L.divIcon({ className: '', html, iconSize: [0, 0], iconAnchor: [0, 0] }),
        interactive: false
      }).addTo(parcelLabelGroup);
    });
  }

  /* Label Patok BMN & Plang BMN saat zoom skala <= 5 m */
  if (showPointLbl) {
    const isMob = window.innerWidth <= 640;
    const visPts = bidangIndex.filter(x => {
      if (!x.isPoint || !x.ptLabel || !state[x.id] || layerLabelsOn[x.id] === false) return false;
      if (!vb.contains([x.lat, x.lng])) return false;
      const flt = (layerFilters[x.id] || '').trim().toLowerCase();
      if (flt && !x.key.includes(flt)) return false;
      return true;
    });
    // Prioritaskan Plang BMN terlebih dahulu agar tidak tertutup Patok di dekatnya
    visPts.sort((a, b) => (a.id === 'plang_bmn' ? 0 : 1) - (b.id === 'plang_bmn' ? 0 : 1));

    const ptPlaced = [];
    const gap = 8;
    const estH = isMob ? 15 : 17;
    visPts.forEach(x => {
      const text = x.ptLabel;
      const estW = Math.max(isMob ? 42 : 48, Math.round(text.length * (isMob ? 5.6 : 6.2) + 10));
      const pt = map.latLngToLayerPoint([x.lat, x.lng]);
      const candidates = [
        { x1: pt.x - estW / 2, y1: pt.y - gap - estH, x2: pt.x + estW / 2, y2: pt.y - gap, tf: 'translate(-50%,calc(-100% - 8px))' },
        { x1: pt.x - estW / 2, y1: pt.y + gap, x2: pt.x + estW / 2, y2: pt.y + gap + estH, tf: 'translate(-50%,8px)' },
        { x1: pt.x + gap, y1: pt.y - estH / 2, x2: pt.x + gap + estW, y2: pt.y + estH / 2, tf: 'translate(8px,-50%)' },
        { x1: pt.x - gap - estW, y1: pt.y - estH / 2, x2: pt.x - gap, y2: pt.y + estH / 2, tf: 'translate(calc(-100% - 8px),-50%)' }
      ];
      const chosen = candidates.find(c => !ptPlaced.some(b => !(c.x2 < b.x1 || c.x1 > b.x2 || c.y2 < b.y1 || c.y1 > b.y2)));
      if (!chosen) return;
      ptPlaced.push(chosen);

      const cls = x.id === 'plang_bmn' ? 'plang' : (x.id === 'patok_subwp' ? 'patok-subwp' : 'patok-kipp');
      const safeTxt = String(text).replace(/</g, '&lt;');
      const ptMk = L.marker([x.lat, x.lng], {
        icon: L.divIcon({
          className: '',
          html: `<div class="pt-lbl ${cls}" style="transform:${chosen.tf}">${safeTxt}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        }),
        interactive: true,
        zIndexOffset: x.id === 'plang_bmn' ? 300 : 200
      }).addTo(parcelLabelGroup);
      ptMk.on('click', e => {
        if (window.toolMode || document.body.classList.contains('pdf-mode')) return;
        L.DomEvent.stopPropagation(e);
        if (x.layer && x.layer.feature) {
          showAttr(x.metaName || LAYER_NAMES[x.id] || x.id, x.layer.feature.properties, x.layer, L.latLng(x.lat, x.lng));
        }
      });
    });
  }
}
let lblTimer = 0;
function scheduleLabelUpdate() {
  clearTimeout(lblTimer);
  lblTimer = setTimeout(() => { updateParcelLabels(); updateSelectedEdges(); }, 70);
}
map.on('zoomend moveend', scheduleLabelUpdate);
updateParcelLabels();
const LAYER_NAMES = { kipp: 'KIPP 1A', subwp: 'SubWP 1B', ipa: 'IPA', transmisi: 'Transmisi 1', ipal_tpst: 'IPAL 1 dan TPST', ipal_2: 'IPAL 2', patok_kipp: 'Patok KIPP 1A', patok_subwp: 'Patok SubWP 1B', plang_bmn: 'Plang BMN' };
const _matches = matches;
matches = function (q) {
  const raw = q.trim(), ql = raw.toLowerCase();
  if (!ql) return [];
  const isCoord = /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/.test(raw);
  const res = _matches(q).map(p => ({ ...p, layerId: 'place', badge: 'Lokasi' }));
  if (!isCoord) {
    const seenBidang = new Set();
    bidangIndex.forEach(x => {
      if (!x.key.includes(ql)) return;
      const dedupKey = x.id + '|' + String(x.nis || '').trim().toLowerCase() + '|' + String(x.owner || '').trim().toLowerCase();
      if (seenBidang.has(dedupKey)) return;
      seenBidang.add(dedupKey);
      res.push({
        name: x.label,
        title: x.isPoint ? x.label : ((x.owner || 'Tanpa Nama') + (x.nis ? ' (NIS ' + x.nis + ')' : '')),
        sub: x.isPoint ? x.luas : ('Luas: ' + x.luas),
        lat: x.lat,
        lng: x.lng,
        zoom: 19,
        layerId: x.id,
        badge: LAYER_NAMES[x.id] || x.id
      });
    });
  }
  const seenName = new Set();
  return res.filter(item => {
    const k = (item.layerId || '') + '|' + item.name.toLowerCase();
    if (seenName.has(k)) return false;
    seenName.add(k);
    return true;
  });
};

let lastSearchList = [];
function goSearchResult(idx) {
  const p = lastSearchList[idx];
  if (!p) return;
  map.flyTo([p.lat, p.lng], p.zoom || 19, { duration: 1.1 });
  setPin([p.lat, p.lng]);
  $('q').value = p.title || p.name;
  $('suggest').classList.remove('on');
}
function renderSearchRows(list) {
  lastSearchList = list;
  if (!list.length) return '';
  const hdr = `<div class="sr-count">Ditemukan ${list.length} hasil</div>`;
  return hdr + list.map((p, i) => {
    const cls = 'sr-' + (p.layerId || 'place');
    const title = (p.title || p.name).replace(/</g, '&lt;');
    const sub = p.sub ? `<small>${p.sub.replace(/</g, '&lt;')}</small>` : '';
    const badge = p.badge ? `<span class="sr-badge">${p.badge}</span>` : '';
    return `<div class="sr-row ${cls}" onclick="goSearchResult(${i})"><div class="sr-txt"><b>${title}</b>${sub}</div>${badge}</div>`;
  }).join('');
}

$('q').addEventListener('input', e => {
  const v = e.target.value, s = $('suggest');
  if (!v.trim()) { s.classList.remove('on'); return; }
  const m = matches(v);
  s.innerHTML = m.length ? renderSearchRows(m) : '<div class="sr-row">Lokasi / bidang tidak ditemukan</div>';
  s.classList.add('on');
});
function doSearch() {
  const v = $('q').value, m = matches(v);
  if (m.length) { lastSearchList = m; return goSearchResult(0); }
  if (!v.trim()) return;
  geocode(v).then(r => {
    if (!r.length) return toast('Lokasi tidak ditemukan');
    lastSearchList = r.map(p => ({ ...p, layerId: 'place', badge: 'Lokasi' }));
    goSearchResult(0);
  });
}
function panelSearch(v) {
  const m = matches(v);
  $('cariRes').innerHTML = m.length ? renderSearchRows(m) : (v.trim() ? '<div class="empty">Tidak ditemukan</div>' : '');
}
function getBidangFitOpts() {
  const isMob = window.innerWidth <= 640;
  return isMob
    ? { paddingTopLeft: [16, 56], paddingBottomRight: [20, 72], maxZoom: 18 }
    : { paddingTopLeft: [96, 72], paddingBottomRight: [68, 48], maxZoom: 18 };
}
let userMovedInitialView = false;
let autoFittingBidang = false;
function fitAllBidang(animate = false) {
  if (!allBounds || !allBounds.isValid()) return;
  autoFittingBidang = true;
  try {
    map.invalidateSize(false);
    map.fitBounds(allBounds, { ...getBidangFitOpts(), animate });
  } finally {
    setTimeout(() => { autoFittingBidang = false; }, animate ? 400 : 50);
  }
}
if (allBounds) {
  ATLAS.unshift({ n: 'IKN — Bidang Tanah KIPP, SubWP, IPA, Transmisi, IPAL 1-2 & TPST', lat: allBounds.getCenter().lat, lng: allBounds.getCenter().lng, z: 14, base: 'sat', ov: false });
  setLayer('tanah', false);   // sembunyikan overlay contoh Bundaran HI
  resetView = function () { fitAllBidang(true); };
  if (!new URLSearchParams(location.search).get('lat')) {
    fitAllBidang(false);
    requestAnimationFrame(() => { if (!userMovedInitialView) fitAllBidang(false); });
    map.once('dragstart', () => { userMovedInitialView = true; });
    map.on('zoomstart', () => { if (!autoFittingBidang) userMovedInitialView = true; });
    let _fitResizeT = 0;
    window.addEventListener('resize', () => {
      if (userMovedInitialView) return;
      clearTimeout(_fitResizeT);
      _fitResizeT = setTimeout(() => { fitAllBidang(false); }, 150);
    });
  }
}

/* ---------- Pin lokasi (marker biru tua seperti BHUMI) ---------- */
const pinIcon = L.divIcon({
  className: '', iconSize: [26, 34], iconAnchor: [13, 33],
  html: '<svg width="26" height="34" viewBox="0 0 26 34"><path d="M13 1C6.4 1 1 6.3 1 12.9 1 21.7 13 33 13 33s12-11.3 12-20.1C25 6.3 19.6 1 13 1z" fill="#0b4f73" stroke="#fff" stroke-width="1.6"/><circle cx="13" cy="13" r="4.6" fill="#fff"/></svg>'
});
let pin = null;
function setPin(ll) { if (pin) map.removeLayer(pin); pin = L.marker(ll, { icon: pinIcon, interactive: false, zIndexOffset: 1000 }).addTo(map); }
const _goPlace = goPlace;
goPlace = function (i) { _goPlace(i); const p = D.places[i]; if (p) setPin([p.lat, p.lng]); };
map.on('click', e => { if (!window.toolMode && !document.body.classList.contains('pdf-mode')) { clearSelectedParcel(); setPin(e.latlng); } });

/* ---------- Modal Layers (Pengaturan Peta & Katalog Data) ---------- */
const LM_CATS = [
  { id: 'atlas', name: 'Atlas' },
  { id: 'utama', name: 'Dataset Utama', hasLayers: true },
  { id: 'igt', name: 'IGT Kebijakan Satu Peta' },
  { id: 'turunan', name: 'Dataset Turunan' },
  { id: 'eksternal', name: 'Dataset Eksternal' },
  { id: 'd3', name: 'Data 3D' },
  { id: 'rtr', name: 'Rencana Tata Ruang' }
];
function openLayersModal() {
  renderLmCatalog();
  openModal('layersModal');
}
function renderLmCatalog() {
  const folderIco = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
  $('lmCatalogList').innerHTML = LM_CATS.map(c => {
    const sub = c.hasLayers ? D.catalog.map(l => `
      <div class="item">
        <div>${l.name}<small>${l.desc}</small></div>
        <button class="btn ${state[l.id] ? 'ghost' : ''}" onclick="setLayer('${l.id}',${!state[l.id]});renderLmCatalog()">${state[l.id] ? 'Aktif' : 'Tambah'}</button>
      </div>`).join('') : '<div class="hint" style="margin:4px 0">Klik untuk membuka fitur terkait.</div>';
    return `<div class="lm-cat-item">
      <button class="lm-cat-btn" onclick="handleLmCat('${c.id}')">
        <span class="lm-cat-l">${folderIco}<span>${c.name}</span></span>
        <span>›</span>
      </button>
      <div id="lmSub-${c.id}" class="lm-cat-sub">${sub}</div>
    </div>`;
  }).join('');
}
function handleLmCat(id) {
  if (id === 'atlas') { closeModal('layersModal'); return openTool('atlas'); }
  if (id === 'd3') { closeModal('layersModal'); return openTool('d3'); }
  const el = $('lmSub-' + id);
  if (el) el.classList.toggle('on');
}

/* ---------- Panel Pencarian (Koordinat / Bidang / Batas) ---------- */
let curCariTab = 'koordinat';
function switchCariTab(tab, btn) {
  curCariTab = tab;
  document.querySelectorAll('.cari-tab').forEach(b => b.classList.remove('on'));
  if (btn) btn.classList.add('on');
  $('cariRes').innerHTML = '';
  renderCariTab();
}
function renderCariTab() {
  const box = $('cariTabContent');
  if (!box) return;
  if (curCariTab === 'koordinat') {
    box.innerHTML = `
      <p class="cari-desc">Masukkan longitude dan latitude dari koordinat yang Anda cari. Klik <b>Cari Koordinat</b> untuk menemukan titik lokasi pada peta.</p>
      <label class="cari-lbl">Longitude</label>
      <input id="inLng" class="cari-in" placeholder="Masukkan Longitude" oninput="checkCoordReady()"/>
      <label class="cari-lbl">Latitude</label>
      <input id="inLat" class="cari-in" placeholder="Masukkan Latitude" oninput="checkCoordReady()"/>
      <button id="btnCariCoord" class="cari-submit" onclick="searchCoord()">Cari Koordinat</button>
      <button class="cari-reset" onclick="resetCoord()">Atur ulang</button>`;
  } else if (curCariTab === 'bidang') {
    box.innerHTML = `
      <p class="cari-desc">Cari bidang tanah berdasarkan <b>NIS</b>, <b>Nama Pemilik</b>, atau <b>Alas Hak</b> dari data bidang yang tersedia.</p>
      <label class="cari-lbl">NIS / Nama Pemilik</label>
      <input id="inBidang" class="cari-in" placeholder="Contoh: 01 atau nama pemilik" oninput="searchBidangTab(this.value)"/>`;
  } else {
    box.innerHTML = `
      <p class="cari-desc">Cari batas administrasi atau wilayah (Desa, Kecamatan, Kabupaten/Kota).</p>
      <label class="cari-lbl">Nama Wilayah</label>
      <input id="inBatas" class="cari-in" placeholder="Contoh: Pemaluan, Sepaku, IKN" oninput="panelSearch(this.value)"/>`;
  }
}
function checkCoordReady() {
  const ok = ($('inLng').value.trim() !== '' && $('inLat').value.trim() !== '');
  $('btnCariCoord').classList.toggle('ready', ok);
}
function searchCoord() {
  const lng = parseFloat($('inLng').value.replace(',', '.'));
  const lat = parseFloat($('inLat').value.replace(',', '.'));
  if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return toast('Koordinat tidak valid');
  }
  map.flyTo([lat, lng], 18, { duration: 1.1 });
  setPin([lat, lng]);
}
function resetCoord() {
  if ($('inLng')) $('inLng').value = '';
  if ($('inLat')) $('inLat').value = '';
  checkCoordReady();
}
function searchBidangTab(v) {
  const q = v.trim().toLowerCase();
  if (!q) { $('cariRes').innerHTML = ''; return; }
  const seen = new Set();
  const list = [];
  bidangIndex.forEach(x => {
    if (!x.key.includes(q)) return;
    const dedupKey = x.id + '|' + String(x.nis || '').trim().toLowerCase() + '|' + String(x.owner || '').trim().toLowerCase();
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    list.push({
      name: x.label,
      title: x.isPoint ? x.label : ((x.owner || 'Tanpa Nama') + (x.nis ? ' (NIS ' + x.nis + ')' : '')),
      sub: x.isPoint ? x.luas : ('Luas: ' + x.luas),
      lat: x.lat,
      lng: x.lng,
      zoom: 19,
      layerId: x.id,
      badge: LAYER_NAMES[x.id] || x.id
    });
  });
  $('cariRes').innerHTML = list.length ? renderSearchRows(list) : '<div class="empty">Bidang tidak ditemukan</div>';
}
renderCariTab();

/* ---------- Export Peta PDF (Template PU / IKN — Semua Elemen Bisa Diedit) ---------- */
let pdfInsetMap = null, pdfInsetRect = null, pdfInsetBidang = null, pdfAutoFit = true, pdfIsPrinting = false;
const pdfLegendLabels = {};

function fitPdfSheet() {
  if (pdfIsPrinting) return;
  const sheet = $('pdfSheet'), ov = $('pdfOverlay');
  if (!sheet || !ov || !document.body.classList.contains('pdf-mode')) return;
  const isDesk = window.innerWidth >= 769;
  const mejaOn = document.body.classList.contains('pdf-meja-open');
  const barH = (document.querySelector('.pdf-topbar')?.offsetHeight || 48);
  ov.style.paddingTop = (barH + 10) + 'px';
  const sideW = (mejaOn && isDesk) ? 360 : 0;
  const botH = (mejaOn && !isDesk) ? Math.round(window.innerHeight * 0.44) : 0;
  const topH = barH + 22;
  if (!pdfAutoFit) {
    sheet.style.transform = '';
    sheet.style.marginBottom = '';
    ov.style.alignItems = (window.innerWidth - sideW) < sheet.offsetWidth + 20 ? 'flex-start' : 'center';
    if ($('pdfFitBtn')) $('pdfFitBtn').textContent = 'Fit';
    return;
  }
  sheet.style.transform = '';
  const sw = sheet.offsetWidth, sh = sheet.offsetHeight;
  const availW = Math.max(240, window.innerWidth - sideW - 24);
  const availH = Math.max(160, window.innerHeight - topH - botH);
  const sc = Math.min(1, availW / sw, availH / sh);
  if (sc < 1) {
    sheet.style.transform = `scale(${sc.toFixed(4)})`;
    sheet.style.marginBottom = `-${Math.round(sh * (1 - sc))}px`;
  } else {
    sheet.style.marginBottom = '';
  }
  ov.style.alignItems = 'center';
  if ($('pdfFitBtn')) $('pdfFitBtn').textContent = '100%';
}

function togglePdfFit() {
  pdfAutoFit = !pdfAutoFit;
  fitPdfSheet();
}
window.addEventListener('resize', fitPdfSheet);

function llToTM3(lat, lng) {
  const a = 6378137.0, f = 1 / 298.257223563, e2 = 2 * f - f * f, ep2 = e2 / (1 - e2), k0 = 0.9999, lon0 = 115.5 * Math.PI / 180;
  const p = lat * Math.PI / 180, l = lng * Math.PI / 180;
  const s = Math.sin(p), c = Math.cos(p), t = Math.tan(p);
  const N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep2 * c * c, A = c * (l - lon0);
  const M = a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * Math.pow(e2, 3) / 256) * p
    - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * Math.pow(e2, 3) / 1024) * Math.sin(2 * p)
    + (15 * e2 * e2 / 256 + 45 * Math.pow(e2, 3) / 1024) * Math.sin(4 * p)
    - (35 * Math.pow(e2, 3) / 3072) * Math.sin(6 * p));
  const E = 200000.0 + k0 * N * (A + (1 - T + C) * Math.pow(A, 3) / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * Math.pow(A, 5) / 120);
  const Nor = 1500000.0 + k0 * (M + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4) / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * Math.pow(A, 6) / 720));
  return { E, N: Nor };
}

TOOLS.pdf = {
  title: 'Cetak / Export PDF',
  render: () => `
    <p class="hint">Template layout kartografi resmi. Semua teks dan logo juga dapat <b>diklik &amp; diedit langsung</b> pada pratinjau layout.</p>
    <label class="cari-lbl">Instansi Baris 1</label>
    <input id="pdfInst1In" class="field" value="KEMENTERIAN PEKERJAAN UMUM"/>
    <label class="cari-lbl">Instansi Baris 2</label>
    <input id="pdfInst2In" class="field" value="DIREKTORAT JENDERAL CIPTA KARYA"/>
    <label class="cari-lbl">Instansi Baris 3</label>
    <input id="pdfInst3In" class="field" value="BALAI PENATAAN BANGUNAN, PRASARANA DAN KAWASAN KALIMANTAN TIMUR"/>
    <label class="cari-lbl">Judul Peta</label>
    <input id="pdfTitleIn" class="field" value="PETA STATUS PENGADAAN TANAH"/>
    <label class="cari-lbl">Subjudul Peta</label>
    <input id="pdfSubIn" class="field" value="PEMBANGUNAN INFRASTRUKTUR IKN TAHAP I"/>
    <label class="cari-lbl">Sumber Data</label>
    <input id="pdfSrcIn" class="field" value="1. Peta Bidang Tanah ATR/BPN (DGN95 TM-3 Zona 50.1)"/>
    <label class="cari-lbl">Ukuran &amp; Orientasi Kertas</label>
    <select id="pdfPaperIn" class="field">
      <option value="a4-land">A4 Landscape (297 × 210 mm)</option>
      <option value="a4-port">A4 Portrait (210 × 297 mm)</option>
      <option value="a3-land">A3 Landscape (420 × 297 mm)</option>
    </select>
    <div style="display:flex;gap:6px;margin-bottom:10px">
      <button class="btn ghost" style="flex:1" onclick="$('pdfLogoIn').click()">Ganti Logo</button>
    </div>
    <button class="btn" style="width:100%;height:38px;font-size:12.5px" onclick="openPdfPreview()">Pratinjau &amp; Export PDF</button>`
};

function onPdfLogoUpload(ev) {
  const f = ev.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    $('pdfLogoImg').src = r.result;
    $('pdfLogoImg').style.display = 'block';
    $('pdfLogoSvg').style.display = 'none';
    toast('Logo diperbarui');
  };
  r.readAsDataURL(f);
  ev.target.value = '';
}

function changePdfPaper(paper) {
  $('pdfSheet').className = 'pdf-sheet ' + paper;
  let stEl = $('pdfPageStyle');
  if (!stEl) { stEl = document.createElement('style'); stEl.id = 'pdfPageStyle'; document.head.appendChild(stEl); }
  const pageSize = paper === 'a4-port' ? 'A4 portrait' : (paper === 'a3-land' ? 'A3 landscape' : 'A4 landscape');
  stEl.textContent = `@page { size: ${pageSize}; margin: 4mm; }`;
  setTimeout(() => {
    map.invalidateSize();
    if (pdfInsetMap) pdfInsetMap.invalidateSize();
    updatePdfLiveInfo();
    fitPdfSheet();
  }, 80);
}

function updatePdfLiveInfo() {
  if (!document.body.classList.contains('pdf-mode')) return;
  const c = map.getCenter();
  const vb = map.getBounds();
  const mpp = 156543.03392 * Math.cos(c.lat * Math.PI / 180) / Math.pow(2, map.getZoom());
  const scaleDenom = Math.max(100, Math.round((mpp / 0.000264583) / 100) * 100);
  $('pdfScaleNum').textContent = 'Skala: 1:' + scaleDenom.toLocaleString('id-ID');

  // Skala batang 0 - s - 2s - 4s - 6s Meters
  const nice = [5, 10, 25, 50, 100, 200, 500, 1000, 2000];
  let step = 50; for (const n of nice) if ((n * 6) / mpp <= 150) step = n;
  const snums = $('pdfScaleNums');
  if (snums) snums.innerHTML = `<span>0</span><span>${step}</span><span>${step * 2}</span><span>${step * 4}</span><span>${step * 6}</span>`;

  // Legenda dinamis: hanya bidang tanah yang terlihat pada kanvas utama
  const vis = D.catalog.filter(l => {
    if (!mejaLayers[l.id] || !state[l.id] || !l.legend || !l.legend.length) return false;
    if (bidangLayers[l.id]) {
      const flt = (layerFilters[l.id] || '').trim().toLowerCase();
      return bidangIndex.some(x => x.id === l.id && vb.intersects(x.bounds) && (!flt || x.key.includes(flt)));
    }
    return false;
  });
  let legHtml = vis.map(l => {
    const st = layerStyles[l.id];
    return l.legend.map((x, idx) => {
      const bg = (st && idx === 0) ? st.fill : x[0];
      const bd = (st && idx === 0) ? st.stroke : (x[2] || x[0]);
      const key = l.id + '_' + idx;
      const lbl = (pdfLegendLabels[key] !== undefined ? pdfLegendLabels[key] : x[1]).replace(/</g, '&lt;');
      return `<div class="pdf-lg-item"><i style="background:${bg};border:1.5px solid ${bd}"></i><span class="pdf-ed" contenteditable="true" oninput="pdfLegendLabels['${key}']=this.textContent">${lbl}</span></div>`;
    }).join('');
  }).join('');
  if (selectedLayer && selectedLayer.getBounds && vb.intersects(selectedLayer.getBounds())) {
    const selLbl = (pdfLegendLabels.selected !== undefined ? pdfLegendLabels.selected : 'Bidang Terpilih').replace(/</g, '&lt;');
    legHtml += `<div class="pdf-lg-item"><i style="background:#ff7043;border:1.5px solid #dc2626"></i><span class="pdf-ed" contenteditable="true" oninput="pdfLegendLabels.selected=this.textContent">${selLbl}</span></div>`;
  }
  $('pdfLegendList').innerHTML = legHtml || '<span style="color:#64748b">Tidak ada bidang pada kanvas</span>';

  // Grid & koordinat TM-3 Zone 50.1 pada margin atas & kiri bingkai peta
  const gridEl = $('pdfGridOverlay'), topEl = $('pdfTopTicks'), leftEl = $('pdfLeftTicks');
  if (gridEl && topEl && leftEl) {
    const sw = vb.getSouthWest(), ne = vb.getNorthEast();
    let gHtml = '', tHtml = '', lHtml = '';
    const cols = 4, rows = 4;
    for (let i = 0; i < cols; i++) {
      const pct = ((i + 0.5) / cols) * 100;
      const lng = sw.lng + (ne.lng - sw.lng) * ((i + 0.5) / cols);
      const tm = llToTM3(c.lat, lng);
      gHtml += `<div class="pdf-grid-v" style="left:${pct}%"></div>`;
      tHtml += `<span class="pdf-tk-t" style="left:${pct}%">${Math.round(tm.E)}</span>`;
    }
    for (let j = 0; j < rows; j++) {
      const pct = ((j + 0.5) / rows) * 100;
      const lat = ne.lat - (ne.lat - sw.lat) * ((j + 0.5) / rows);
      const tm = llToTM3(lat, c.lng);
      gHtml += `<div class="pdf-grid-h" style="top:${pct}%"></div>`;
      lHtml += `<span class="pdf-tk-l" style="top:${pct}%">${Math.round(tm.N)}</span>`;
    }
    gridEl.innerHTML = gHtml;
    topEl.innerHTML = tHtml;
    leftEl.innerHTML = lHtml;
  }

  // Update Inset Peta (kotak biru lokasi yang dipetakan)
  if (pdfInsetMap) {
    pdfInsetMap.setView(c, Math.max(9, map.getZoom() - 5), { animate: false });
    if (pdfInsetRect) { pdfInsetRect.setBounds(vb); pdfInsetRect.bringToFront(); }
    else pdfInsetRect = L.rectangle(vb, { color: '#1d4ed8', weight: 1.8, fillOpacity: 0.12 }).addTo(pdfInsetMap);
  }
}

function syncPdfInsetLayers() {
  if (!pdfInsetMap) return;
  if (!pdfInsetBidang) pdfInsetBidang = L.layerGroup().addTo(pdfInsetMap);
  pdfInsetBidang.clearLayers();
  const canvasRend = L.canvas();
  (window.BIDANG || []).forEach(b => {
    if (!mejaLayers[b.id] || !state[b.id]) return;
    const st = layerStyles[b.id] || BCOL[b.id] || { fill: '#fdbb4b', stroke: '#d97706' };
    L.geoJSON(b.geojson, {
      renderer: canvasRend,
      interactive: false,
      style: { color: st.stroke, weight: 0.8, fillColor: st.fill, fillOpacity: 0.85 },
      pointToLayer: b.gtype === 'Point' ? (f, ll) => L.circleMarker(ll, { renderer: canvasRend, radius: 1.8, color: st.stroke, weight: 0.6, fillColor: st.fill, fillOpacity: 0.95 }) : undefined
    }).addTo(pdfInsetBidang);
  });
  if (pdfInsetRect) pdfInsetRect.bringToFront();
}

let pdfWheelLock = 0, pdfSnapping = false;
function getPdfScaleDenom() {
  const c = map.getCenter();
  const mpp = 156543.03392 * Math.cos(c.lat * Math.PI / 180) / Math.pow(2, map.getZoom());
  return mpp / 0.000264583;
}
function setPdfScaleDenom(targetScale) {
  const s = Math.max(1000, Math.min(100000, Math.round(targetScale / 1000) * 1000));
  const c = map.getCenter();
  const z = Math.log2((156543.03392 * Math.cos(c.lat * Math.PI / 180)) / (s * 0.000264583));
  pdfSnapping = true;
  map.setZoom(Math.max(1, Math.min(24, z)), { animate: false });
  pdfSnapping = false;
  updatePdfLiveInfo();
}
function stepPdfScale(deltaScale) {
  if (!document.body.classList.contains('pdf-mode')) return;
  const cur = Math.max(1000, Math.round(getPdfScaleDenom() / 1000) * 1000);
  setPdfScaleDenom(cur + deltaScale);
}
function onPdfSlotWheel(e) {
  if (!document.body.classList.contains('pdf-mode')) return;
  e.preventDefault();
  const now = Date.now();
  if (now - pdfWheelLock < 110) return;
  pdfWheelLock = now;
  stepPdfScale(e.deltaY > 0 ? 1000 : -1000);
}
function onPdfSlotDblClick(e) {
  if (!document.body.classList.contains('pdf-mode')) return;
  if (e.target.closest('.pdf-zoom-ctl')) return;
  e.preventDefault();
  stepPdfScale(-1000);
}

function openPdfPreview() {
  if ($('pdfInst1In')) $('pdfInst1').textContent = $('pdfInst1In').value.trim();
  if ($('pdfInst2In')) $('pdfInst2').textContent = $('pdfInst2In').value.trim();
  if ($('pdfInst3In')) $('pdfInst3').textContent = $('pdfInst3In').value.trim();
  if ($('pdfTitleIn')) $('pdfTitleOut').textContent = $('pdfTitleIn').value.trim();
  if ($('pdfSubIn')) $('pdfSubOut').textContent = $('pdfSubIn').value.trim();
  if ($('pdfSrcIn') && $('pdfSrcIn').value.trim()) $('pdfMetaOut').textContent = $('pdfSrcIn').value.trim();

  const paper = $('pdfPaperIn')?.value || 'a4-land';
  if ($('pdfPaperQuick')) $('pdfPaperQuick').value = paper;

  closePanels();
  document.body.classList.add('pdf-mode', 'pdf-meja-open');
  renderMeja();
  $('panelMeja').classList.add('on');
  $('pdfOverlay').classList.add('on');
  const slot = $('pdfMapSlot');
  slot.appendChild($('mapWrapper'));

  // Aktifkan zoom per skala 1.000 pada peta pratinjau PDF
  map.options.zoomSnap = 0;
  map.scrollWheelZoom.disable();
  map.doubleClickZoom.disable();
  slot.removeEventListener('wheel', onPdfSlotWheel);
  slot.removeEventListener('dblclick', onPdfSlotDblClick);
  slot.addEventListener('wheel', onPdfSlotWheel, { passive: false });
  slot.addEventListener('dblclick', onPdfSlotDblClick);

  // Init Inset Map sekali saja
  if (!pdfInsetMap) {
    pdfInsetMap = L.map('pdfInsetMap', { zoomControl: false, attributionControl: false, interactive: false, center: map.getCenter(), zoom: 11 });
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 17, maxZoom: 18 }).addTo(pdfInsetMap);
  }
  syncPdfInsetLayers();

  changePdfPaper(paper);
  setTimeout(() => {
    setPdfScaleDenom(Math.max(1000, Math.round(getPdfScaleDenom() / 1000) * 1000));
    updateParcelLabels();
    updateSelectedEdges();
  }, 120);
}

function triggerPdfPrint() {
  pdfIsPrinting = true;
  document.body.classList.add('pdf-printing');
  const sheet = $('pdfSheet'), ov = $('pdfOverlay');
  const wasMeja = document.body.classList.contains('pdf-meja-open');
  if (wasMeja) {
    document.body.classList.remove('pdf-meja-open');
    $('panelMeja').classList.remove('on');
  }
  if (sheet) { sheet.style.transform = ''; sheet.style.marginBottom = ''; }
  if (ov) { ov.style.paddingTop = '0px'; ov.style.paddingBottom = '0px'; }
  map.invalidateSize(false);
  if (pdfInsetMap) pdfInsetMap.invalidateSize(false);
  updatePdfLiveInfo();
  updateParcelLabels();
  updateSelectedEdges();

  let restored = false;
  const mql = window.matchMedia ? window.matchMedia('print') : null;
  const onMql = (e) => { if (!e.matches) restore(); };
  const restore = () => {
    if (restored) return;
    restored = true;
    window.removeEventListener('afterprint', restore);
    if (mql && mql.removeEventListener) mql.removeEventListener('change', onMql);
    pdfIsPrinting = false;
    document.body.classList.remove('pdf-printing');
    if (ov) { ov.style.paddingBottom = ''; }
    if (document.body.classList.contains('pdf-mode')) {
      if (wasMeja) {
        document.body.classList.add('pdf-meja-open');
        $('panelMeja').classList.add('on');
      }
      fitPdfSheet();
      setTimeout(() => { map.invalidateSize(false); if (pdfInsetMap) pdfInsetMap.invalidateSize(false); updatePdfLiveInfo(); }, 80);
    }
  };
  window.addEventListener('afterprint', restore);
  if (mql && mql.addEventListener) mql.addEventListener('change', onMql);
  setTimeout(() => window.print(), 120);
}

function exitPdfPreview() {
  const slot = $('pdfMapSlot');
  if (slot) {
    slot.removeEventListener('wheel', onPdfSlotWheel);
    slot.removeEventListener('dblclick', onPdfSlotDblClick);
  }
  map.options.zoomSnap = 0.1;
  map.scrollWheelZoom.enable();
  map.doubleClickZoom.enable();
  document.body.classList.remove('pdf-mode', 'pdf-meja-open');
  $('panelMeja').classList.remove('on');
  $('pdfOverlay').classList.remove('on');
  document.body.prepend($('mapWrapper'));
  setTimeout(() => {
    map.invalidateSize();
    map.setZoom(Math.round(map.getZoom()), { animate: false });
    updateParcelLabels();
    updateSelectedEdges();
  }, 80);
}

map.on('zoomend', () => {
  if (document.body.classList.contains('pdf-mode') && !pdfSnapping) {
    const cur = getPdfScaleDenom();
    const snapped = Math.max(1000, Math.round(cur / 1000) * 1000);
    if (Math.abs(cur - snapped) > 20) { setPdfScaleDenom(snapped); return; }
  }
  updatePdfLiveInfo();
});
map.on('moveend', updatePdfLiveInfo);

/* ---------- Sinkronisasi Otomatis Atribut dari Google Sheets ---------- */
function parseCsvRows(text) {
  const rows = [];
  let row = [], cell = '', inQ = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cell += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\r') { /* skip */ }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function extractSheetId(urlOrId) {
  if (!urlOrId) return '';
  const m = String(urlOrId).trim().match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(String(urlOrId).trim()) ? String(urlOrId).trim() : '';
}

function utm50sToLL(x, y) {
  const a = 6378137.0, f = 1 / 298.257223563, e2 = 2 * f - f * f, ep2 = e2 / (1 - e2), k0 = 0.9996;
  const lon0 = 117.0 * Math.PI / 180;
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const M = (y - 10000000.0) / k0;
  const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * Math.pow(e2, 3) / 256));
  const p1 = mu
    + (3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32) * Math.sin(2 * mu)
    + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu)
    + (151 * Math.pow(e1, 3) / 96) * Math.sin(6 * mu)
    + (1097 * Math.pow(e1, 4) / 512) * Math.sin(8 * mu);
  const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1);
  const N1 = a / Math.sqrt(1 - e2 * s * s);
  const R1 = a * (1 - e2) / Math.pow(1 - e2 * s * s, 1.5);
  const D = (x - 500000.0) / (N1 * k0);
  const T1 = t * t, C1 = ep2 * c * c;
  const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Math.pow(D, 4) / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Math.pow(D, 6) / 720);
  const lon = lon0 + (D - (1 + 2 * T1 + C1) * Math.pow(D, 3) / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Math.pow(D, 5) / 120) / c;
  return [lat * 180 / Math.PI, lon * 180 / Math.PI];
}

function parseNumCell(v) {
  if (v === undefined || v === null) return NaN;
  const s = String(v).trim().replace(/\s+/g, '');
  if (!s) return NaN;
  // Handle Indonesian decimal comma (e.g. 466234,56) without breaking thousand dots
  const norm = (s.includes(',') && !s.includes('.')) ? s.replace(',', '.') : s.replace(/,/g, '');
  return Number(norm);
}

async function syncFromGoogleSheets() {
  const cfg = window.SHEETS_CONFIG;
  if (!cfg) return;
  const sheetId = extractSheetId(cfg.spreadsheetUrl);
  const csvUrls = cfg.csvUrls || {};
  const tabs = cfg.tabs || {};
  const jobs = [];
  const metaById = {};
  (window.BIDANG || []).forEach(b => { metaById[b.id] = b; });

  (window.BIDANG || []).forEach(b => {
    const customUrl = csvUrls[b.id] ? String(csvUrls[b.id]).trim() : '';
    if (customUrl) {
      jobs.push({ id: b.id, urls: [customUrl] });
    } else if (sheetId && tabs[b.id]) {
      const t = String(tabs[b.id]).trim();
      const cand = [t];
      if (t.includes(' ')) cand.push(t.replace(/\s+/g, '_'));
      jobs.push({
        id: b.id,
        urls: cand.map(name => `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(name)}`)
      });
    }
  });
  if (!jobs.length) return;

  let updated = 0, added = 0;
  await Promise.allSettled(jobs.map(async job => {
    const b = metaById[job.id];
    const isPtLayer = b && b.gtype === 'Point';
    const prefix = job.id.toLowerCase() + '_';
    for (const baseUrl of job.urls) {
      const sep = baseUrl.includes('?') ? '&' : '?';
      const res = await fetch(baseUrl + sep + '_t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) continue;
      const txt = await res.text();
      if (!txt || txt.trim().startsWith('<!DOCTYPE') || txt.trim().startsWith('<html')) continue;
      const rows = parseCsvRows(txt);
      if (rows.length < 2) continue;
      const headers = rows[0].map(h => h.trim());
      const hl = headers.map(h => h.toLowerCase());
      const uidCol = hl.indexOf('uid');
      const xCol = hl.findIndex(h => h === 'utm_x' || h === 'x' || h === 'easting');
      const yCol = hl.findIndex(h => h === 'utm_y' || h === 'y' || h === 'northing');
      if (uidCol < 0 && !(isPtLayer && xCol >= 0 && yCol >= 0)) continue;

      let matchedThisJob = 0;
      for (let r = 1; r < rows.length; r++) {
        const cols = rows[r];
        const rawUid = uidCol >= 0 ? (cols[uidCol] || '').trim().toLowerCase() : '';
        // Skip rows belonging to another layer (when gviz falls back to first sheet)
        if (rawUid && !rawUid.startsWith(prefix)) continue;

        const props = {};
        headers.forEach((h, idx) => {
          if (!h || idx === uidCol || idx === xCol || idx === yCol) return;
          props[h] = (cols[idx] !== undefined ? cols[idx] : '').trim();
        });

        const ux = xCol >= 0 ? parseNumCell(cols[xCol]) : NaN;
        const uy = yCol >= 0 ? parseNumCell(cols[yCol]) : NaN;
        const hasUtm = Number.isFinite(ux) && Number.isFinite(uy) && ux > 100000 && ux < 900000 && uy > 8000000 && uy < 10500000;

        if (rawUid && bidangByUid[rawUid]) {
          const entry = bidangByUid[rawUid];
          entry.feature.properties = props;
          const p = props, it = entry.item;
          if (entry.isPt) {
            if (hasUtm) {
              const [nLat, nLng] = utm50sToLL(ux, uy);
              entry.layer.setLatLng([nLat, nLng]);
              it.lat = nLat; it.lng = nLng;
              it.bounds = L.latLngBounds([nLat, nLng], [nLat, nLng]);
            }
            const pid = p.Nomor !== undefined && p.Nomor !== '' ? String(p.Nomor) : (p.Id !== undefined && p.Id !== '' ? String(p.Id) : '');
            const pNama = p.Nama || p.Name || '';
            const pSub = 'Tahun Terpasang: ' + (p.Tahun_Terpasang || p.Tahun || '2025') + (p.Keterangan ? ' · ' + p.Keterangan : '');
            it.nis = pid ? 'P.' + pid : '';
            it.owner = pNama;
            it.luas = pSub;
            it.ptLabel = formatPointLabel(it.id, pid, pNama);
            it.label = pNama ? (b.name + ' · ' + pNama) : (b.name + (pid ? ' · Nomor ' + pid : ''));
            it.key = ('patok plang bmn ' + it.ptLabel + ' ' + b.name + ' nomor ' + pid + ' ' + Object.values(p).join(' ')).toLowerCase();
          } else {
            const nis = p.NIS || p.nis || '';
            const owner = p.Pemilik || p.PEMILIK || p.Menguasai || p.TEXTSTRING || '';
            const rawLuas = p.Luas_M2 || p.Luas_m2 || (it.ring && it.ring.length >= 3 ? Math.round(polyArea(it.ring)) : '');
            const luas = rawLuas !== '' && !isNaN(Number(rawLuas)) ? Number(rawLuas).toLocaleString('id-ID') + ' m²' : (rawLuas ? rawLuas + ' m²' : '-');
            it.nis = nis;
            it.owner = owner;
            it.luas = luas;
            it.label = b.name + ' · NIS ' + (nis || '-') + ' · ' + owner;
            it.key = Object.values(p).join(' ').toLowerCase();
          }
          matchedThisJob++;
          updated++;
        } else if (isPtLayer && hasUtm && bidangLayers[job.id]) {
          // Titik patok/plang BARU ditambahkan langsung dari Google Sheets (format UTM 50S)
          const [nLat, nLng] = utm50sToLL(ux, uy);
          const st = layerStyles[job.id] || BCOL[job.id] || { fill: '#ef4444', stroke: '#ffffff', weight: 1.5, fillOpacity: 0.95 };
          const feat = { type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [nLng, nLat] } };
          const mk = job.id === 'plang_bmn'
            ? new SquareMarker([nLat, nLng], { pane: 'plangPane', renderer: plangRenderer, radius: 5, color: st.stroke, weight: st.weight || 1.5, fillColor: st.fill, fillOpacity: st.fillOpacity ?? 1 })
            : L.circleMarker([nLat, nLng], { pane: 'patokPane', renderer: patokRenderer, radius: 4, color: st.stroke, weight: st.weight || 1.5, fillColor: st.fill, fillOpacity: st.fillOpacity ?? 0.95 });
          mk.feature = feat;
          mk.on('click', e => { if (window.toolMode || document.body.classList.contains('pdf-mode')) return; L.DomEvent.stopPropagation(e); showAttr(b.name, mk.feature.properties, mk, e.latlng); });
          bidangLayers[job.id].addLayer(mk);
          b.geojson.features.push(feat);

          const pid = props.Nomor !== undefined && props.Nomor !== '' ? String(props.Nomor) : '';
          const pNama = props.Nama || props.Name || '';
          const pSub = 'Tahun Terpasang: ' + (props.Tahun_Terpasang || props.Tahun || '2025') + (props.Keterangan ? ' · ' + props.Keterangan : '');
          const ptLabel = formatPointLabel(job.id, pid, pNama);
          const newItem = {
            id: job.id, isPoint: true, nis: pid ? 'P.' + pid : '', owner: pNama, luas: pSub, ptLabel,
            layer: mk, metaName: b.name,
            ring: null, bounds: L.latLngBounds([nLat, nLng], [nLat, nLng]),
            label: pNama ? (b.name + ' · ' + pNama) : (b.name + (pid ? ' · Nomor ' + pid : '')),
            key: ('patok plang bmn ' + ptLabel + ' ' + b.name + ' nomor ' + pid + ' ' + Object.values(props).join(' ')).toLowerCase(),
            lat: nLat, lng: nLng
          };
          bidangIndex.push(newItem);
          const newUid = rawUid || (prefix + 'sheet_' + r);
          bidangByUid[newUid] = { feature: feat, layer: mk, item: newItem, meta: b, isPt: true };
          matchedThisJob++;
          added++;
        }
      }
      if (matchedThisJob > 0) break;
    }
  }));

  if (updated > 0 || added > 0) {
    if (added > 0) {
      (window.BIDANG || []).forEach(b => {
        const cat = D.catalog.find(c => c.id === b.id);
        if (cat && b.gtype === 'Point') cat.desc = b.desc + ' (' + b.geojson.features.length + ' titik)';
      });
      renderMeja();
      renderKatalog();
      syncPdfInsetLayers();
    }
    updateParcelLabels();
    const msg = added > 0
      ? `Sinkronisasi Sheets: ${updated} diperbarui, ${added} titik baru`
      : `Data disinkronkan dari Google Sheets (${updated} objek)`;
    toast(msg);
  }
}
syncFromGoogleSheets();
