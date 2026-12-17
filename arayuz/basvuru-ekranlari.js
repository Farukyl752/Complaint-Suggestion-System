'use strict';

const $ = id => document.getElementById(id);
const time = value => new Date(value).toLocaleString('tr-TR');
const element = (tag, text) => Object.assign(document.createElement(tag), {textContent: text});

// Adana Merkez Koordinatları ve Hizmet Sınırı (ADANA_BOUNDS ile uyumlu)
const ADANA_CENTER = [37.0017, 35.3289];
const ADANA_SERVICE_BOUNDS = {
  minLat: 36.55,
  maxLat: 37.65,
  minLng: 34.75,
  maxLng: 36.25
};

const ADANA_SERVICE_POLYGON = [
  [ADANA_SERVICE_BOUNDS.minLat, ADANA_SERVICE_BOUNDS.minLng],
  [ADANA_SERVICE_BOUNDS.maxLat, ADANA_SERVICE_BOUNDS.minLng],
  [ADANA_SERVICE_BOUNDS.maxLat, ADANA_SERVICE_BOUNDS.maxLng],
  [ADANA_SERVICE_BOUNDS.minLat, ADANA_SERVICE_BOUNDS.maxLng]
];

const ADANA_ZONES = [
  {name: 'Çukurova / Güzelyalı Mah.', lat: 37.0439, lng: 35.3016, district: 'Çukurova'},
  {name: 'Çukurova / Turgut Özal Bulvarı', lat: 37.0468, lng: 35.2932, district: 'Çukurova'},
  {name: 'Çukurova / Yurt Mah.', lat: 37.0322, lng: 35.2845, district: 'Çukurova'},
  {name: 'Çukurova / Seyhan Baraj Gölü', lat: 37.0585, lng: 35.3292, district: 'Çukurova'},
  {name: 'Seyhan / Baraj Yolu', lat: 37.0195, lng: 35.3168, district: 'Seyhan'},
  {name: 'Seyhan / Gazipaşa Bulvarı', lat: 37.0038, lng: 35.3176, district: 'Seyhan'},
  {name: 'Seyhan / Ziyapaşa & Reşatbey', lat: 36.9968, lng: 35.3258, district: 'Seyhan'},
  {name: 'Seyhan / Merkez Park', lat: 37.0012, lng: 35.3358, district: 'Seyhan'},
  {name: 'Seyhan / Atatürk Parkı', lat: 36.9927, lng: 35.3210, district: 'Seyhan'},
  {name: 'Seyhan / Küçüksaat & Kuruköprü', lat: 36.9866, lng: 35.3264, district: 'Seyhan'},
  {name: 'Seyhan / Tarihi Taşköprü', lat: 36.9862, lng: 35.3351, district: 'Seyhan'},
  {name: 'Sarıçam / Balcalı (Çukurova Üni.)', lat: 37.0593, lng: 35.3562, district: 'Sarıçam'},
  {name: 'Sarıçam / Osmangazi Mah.', lat: 37.0298, lng: 35.3821, district: 'Sarıçam'},
  {name: 'Yüreğir / Yavuzlar & Köprülü', lat: 36.9965, lng: 35.3468, district: 'Yüreğir'},
  {name: 'Yüreğir / Atakent Mah.', lat: 36.9888, lng: 35.3592, district: 'Yüreğir'},
  {name: 'Yüreğir / Kozan Yolu', lat: 37.0068, lng: 35.3675, district: 'Yüreğir'}
];

const ADANA_DISTRICTS = [
  {
    name: 'Çukurova',
    color: '#0284c7',
    coords: [[37.024, 35.245], [37.080, 35.245], [37.080, 35.336], [37.036, 35.332], [37.024, 35.318]]
  },
  {
    name: 'Seyhan',
    color: '#12574e',
    coords: [[36.955, 35.250], [37.024, 35.250], [37.024, 35.334], [36.996, 35.339], [36.955, 35.333]]
  },
  {
    name: 'Sarıçam',
    color: '#15803d',
    coords: [[37.018, 35.338], [37.082, 35.338], [37.082, 35.425], [37.018, 35.425]]
  },
  {
    name: 'Yüreğir',
    color: '#d97706',
    coords: [[36.955, 35.335], [37.018, 35.338], [37.018, 35.415], [36.955, 35.415]]
  }
];

const UNIT_TO_SLUG = {
  'Fen İşleri Müdürlüğü': 'fen-isleri',
  'Temizlik İşleri Müdürlüğü': 'temizlik-isleri',
  'Park ve Bahçeler Müdürlüğü': 'park-bahceler',
  'Su ve Kanalizasyon Birimi': 'su-kanalizasyon',
  'Ulaşım Hizmetleri Müdürlüğü': 'ulasim-hizmetleri',
  'Vatandaş İletişim Birimi': 'vatandas-iletisim'
};

let config, secret = '', staffUsername = '', staffDepartment = '', staffRole = '', rows = [];
let secilenKonum = null;
let marker = null;
let geocodeSeq = 0;

function isWithinAdanaServiceArea(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= ADANA_SERVICE_BOUNDS.minLat &&
    lat <= ADANA_SERVICE_BOUNDS.maxLat &&
    lng >= ADANA_SERVICE_BOUNDS.minLng &&
    lng <= ADANA_SERVICE_BOUNDS.maxLng
  );
}

const map = L.map('map', {
  center: ADANA_CENTER,
  zoom: 12,
  minZoom: 6,
  maxZoom: 19
});

const baseLayers = {
  street: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }),
  satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: 'Tiles &copy; Esri'
  }),
  clean: L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap &copy; CARTO'
  })
};

let activeLayerKey = 'street';
baseLayers.street.on('tileerror', () => {
  $('mapNote').textContent = 'Harita altlığı yüklenemedi (çevrimdışı mod). Adana ilçe bölgelerine tıklayabilir veya koordinat girebilirsiniz.';
}).addTo(map);

const boundaryLayer = L.layerGroup().addTo(map);
L.polygon(ADANA_SERVICE_POLYGON, {
  color: '#0f4c45',
  weight: 2.5,
  dashArray: '8 6',
  fillColor: '#12574e',
  fillOpacity: 0.03,
  interactive: false
}).addTo(boundaryLayer);

const districtLayer = L.layerGroup().addTo(map);
for (const d of ADANA_DISTRICTS) {
  const poly = L.polygon(d.coords, {
    color: d.color,
    weight: 1.8,
    dashArray: '5 5',
    fillColor: d.color,
    fillOpacity: 0.08
  });
  poly.bindTooltip(d.name, {direction: 'center', className: 'district-label', sticky: false});
  poly.on('mouseover', () => poly.setStyle({fillOpacity: 0.16, weight: 2.5}));
  poly.on('mouseout', () => poly.setStyle({fillOpacity: 0.08, weight: 1.8}));
  poly.on('click', e => selectLocation(e.latlng.lat, e.latlng.lng, {districtHint: d.name}));
  poly.addTo(districtLayer);
}

for (let i = 0; i < ADANA_ZONES.length; i++) {
  const z = ADANA_ZONES[i];
  $('quickZone').add(new Option(z.name, String(i)));
}

function detectLocalAdanaRegion(lat, lng, districtHint = '') {
  let nearest = null;
  let minDist = Infinity;
  for (const z of ADANA_ZONES) {
    const dLat = (lat - z.lat) * 111;
    const dLng = (lng - z.lng) * 89;
    const km = Math.hypot(dLat, dLng);
    if (km < minDist) {
      minDist = km;
      nearest = z;
    }
  }
  if (nearest && minDist <= 8) return `Adana - ${nearest.name}`;
  if (districtHint) return `Adana - ${districtHint}`;
  if (isWithinAdanaServiceArea(lat, lng)) return 'Adana';
  return `Hizmet Sınırı Dışı (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

async function enrichRegionName(lat, lng, seq) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=tr`;
    const res = await fetch(url, {signal: AbortSignal.timeout(2500)});
    if (!res.ok) return;
    const data = await res.json();
    if (seq !== geocodeSeq || !data.address) return;
    const a = data.address;
    const il = a.province || a.city || '';
    const ilce = a.town || a.city_district || a.county || a.municipality || '';
    const mahalle = a.suburb || a.neighbourhood || a.quarter || a.village || '';
    const sokak = a.road || a.pedestrian || '';
    const parts = [il, [ilce, mahalle].filter(Boolean).join(' / '), sokak].filter(Boolean);
    if (parts.length >= 2) {
      const fullAddress = parts.join(' · ').slice(0, 180);
      $('region').value = fullAddress;
      if (secilenKonum) secilenKonum.bolge = fullAddress;
      if (marker) marker.bindPopup(`<strong>📍 ${fullAddress}</strong><br>${lat.toFixed(5)}, ${lng.toFixed(5)}`).openPopup();
    }
  } catch { /* Çevrimdışı modda yerel bölge adı kalır */ }
}

function makePinIcon(inBounds) {
  return L.divIcon({
    className: 'kb-pin-wrap',
    html: `<div class="kb-pin${inBounds ? '' : ' out-of-bounds'}"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 24],
    popupAnchor: [0, -24]
  });
}

function mark(lat, lng, label, inBounds = true) {
  const icon = makePinIcon(inBounds);
  if (marker) {
    marker.setLatLng([lat, lng]);
    marker.setIcon(icon);
  } else {
    marker = L.marker([lat, lng], {icon}).addTo(map);
  }
  if (label) {
    const statusLine = inBounds ? '' : '<br><span style="color:#b91c1c;font-weight:700">⚠ Adana hizmet sınırı dışında</span>';
    marker.bindPopup(`<strong>📍 ${label}</strong><br>${lat.toFixed(5)}, ${lng.toFixed(5)}${statusLine}`).openPopup();
  }
}

function updateBoundaryBanner(lat, lng) {
  const inBounds = isWithinAdanaServiceArea(lat, lng);
  const banner = $('boundaryStatus');
  banner.hidden = false;
  banner.className = 'boundary-banner ' + (inBounds ? 'in-bounds' : 'out-bounds');
  banner.replaceChildren();
  if (inBounds) {
    banner.append(element('span', '✓ Seçilen konum Adana hizmet sınırı içinde.'));
  } else {
    banner.append(element('span', `⚠ Uyarı: Seçilen konum Adana hizmet sınırı dışında (${ADANA_SERVICE_BOUNDS.minLat}–${ADANA_SERVICE_BOUNDS.maxLat} Enlem, ${ADANA_SERVICE_BOUNDS.minLng}–${ADANA_SERVICE_BOUNDS.maxLng} Boylam).`));
    const backBtn = element('button', "Adana'ya Dön");
    backBtn.type = 'button';
    backBtn.className = 'mini-btn';
    backBtn.onclick = () => map.flyTo(ADANA_CENTER, 12, {duration: 0.6});
    banner.append(backBtn);
  }
  return inBounds;
}

function selectLocation(rawLat, rawLng, {explicitLabel = '', districtHint = '', flyZoom = 0, skipReverse = false} = {}) {
  const lat = Number(rawLat.toFixed(6));
  const lng = Number(rawLng.toFixed(6));
  const inBounds = updateBoundaryBanner(lat, lng);
  const label = explicitLabel || detectLocalAdanaRegion(lat, lng, districtHint);

  secilenKonum = {bolge: label, lat, lng, inBounds};
  $('lat').value = lat;
  $('lng').value = lng;
  $('region').value = label;
  $('mapNote').textContent = `Seçilen nokta: ${label} (${lat}, ${lng})`;

  mark(lat, lng, label, inBounds);
  if (flyZoom) map.flyTo([lat, lng], flyZoom, {duration: 0.7});

  if (!skipReverse) {
    geocodeSeq += 1;
    enrichRegionName(lat, lng, geocodeSeq);
  }
}

map.on('click', e => {
  const point = e.latlng.wrap();
  selectLocation(point.lat, point.lng);
});

for (const id of ['lat', 'lng']) {
  $(id).addEventListener('change', () => {
    if ($('lat').validity.valid && $('lng').validity.valid && $('lat').value !== '' && $('lng').value !== '') {
      const lat = Number($('lat').value);
      const lng = Number($('lng').value);
      selectLocation(lat, lng, {flyZoom: Math.max(map.getZoom(), 11)});
    }
  });
}

for (const btn of document.querySelectorAll('[data-layer]')) {
  btn.addEventListener('click', () => {
    const key = btn.dataset.layer;
    if (key === activeLayerKey) return;
    map.removeLayer(baseLayers[activeLayerKey]);
    baseLayers[key].addTo(map);
    activeLayerKey = key;
    for (const b of document.querySelectorAll('[data-layer]')) b.classList.toggle('active', b === btn);
  });
}

$('toggleBoundary').onclick = () => {
  const active = $('toggleBoundary').classList.toggle('active');
  if (active) boundaryLayer.addTo(map);
  else map.removeLayer(boundaryLayer);
};

$('toggleDistricts').onclick = () => {
  const active = $('toggleDistricts').classList.toggle('active');
  if (active) districtLayer.addTo(map);
  else map.removeLayer(districtLayer);
};

$('quickZone').onchange = () => {
  const idx = $('quickZone').value;
  if (idx === '') return;
  const z = ADANA_ZONES[Number(idx)];
  if (z) selectLocation(z.lat, z.lng, {explicitLabel: `Adana - ${z.name}`, flyZoom: 15, skipReverse: true});
};

$('resetAdana').onclick = () => {
  map.flyTo(ADANA_CENTER, 12, {duration: 0.6});
};

$('locateBtn').onclick = () => {
  if (!navigator.geolocation) {
    $('mapNote').textContent = 'Tarayıcınız konum servisini desteklemiyor.';
    return;
  }
  $('mapNote').textContent = 'Konumunuz alınıyor…';
  navigator.geolocation.getCurrentPosition(
    pos => selectLocation(pos.coords.latitude, pos.coords.longitude, {flyZoom: 16}),
    () => $('mapNote').textContent = 'Konum izni alınamadı. Haritadan manuel tıklayarak seçebilirsiniz.',
    {timeout: 6000}
  );
};

$('toggleExpand').onclick = () => {
  const expanded = $('mapCard').classList.toggle('expanded');
  $('toggleExpand').textContent = expanded ? '⤡ Küçült' : '⤢ Büyüt';
  setTimeout(() => map.invalidateSize(), 150);
};

async function sikayetCallback(veri) {
  return await api('reports', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(veri)
  });
}

let staffMap = null;
let staffMarkersLayer = null;

function ensureStaffMap() {
  if (staffMap) {
    setTimeout(() => staffMap.invalidateSize(), 80);
    return;
  }
  staffMap = L.map('staffMap', {center: ADANA_CENTER, zoom: 12});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(staffMap);
  L.polygon(ADANA_SERVICE_POLYGON, {
    color: '#0f4c45',
    weight: 2,
    dashArray: '6 6',
    fillOpacity: 0.02,
    interactive: false
  }).addTo(staffMap);
  staffMarkersLayer = L.layerGroup().addTo(staffMap);
}

function navigate() {
  const pages = ['basvuru', 'takip', 'personel'];
  const page = pages.includes(location.hash.slice(1)) ? location.hash.slice(1) : pages[0];
  for (const id of pages) $(id).hidden = id !== page;
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#' + page) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (page === 'basvuru') setTimeout(() => map.invalidateSize(), 60);
  if (page === 'personel' && !$('desk').hidden) ensureStaffMap();
}
window.addEventListener('hashchange', navigate);
navigate();

async function api(path, options) {
  const response = await fetch('/api/' + path, options);
  const result = await response.json();
  if (!response.ok) {
    const err = new Error(result.error || 'İşlem tamamlanamadı.');
    err.status = response.status;
    throw err;
  }
  return result;
}

async function init() {
  config = await api('config');
  for (const [category, unit] of Object.entries(config.departments)) {
    $('category').add(new Option(category, category));
    $('unit').add(new Option(unit, unit));
  }
}
init().catch(() => $('submitMsg').textContent = 'Bağlantı kurulamadı. Sayfayı yenileyin.');

$('category').onchange = () => {
  const unit = config.departments[$('category').value];
  $('route').textContent = unit ? 'Yönlendirilecek birim: ' + unit : '';
};

$('report').onsubmit = async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  $('submitMsg').textContent = 'Başvurunuz işleniyor…';
  try {
    const report = {
      kind: new FormData($('report')).get('kind'),
      category: $('category').value,
      description: $('description').value,
      lat: Number($('lat').value),
      lng: Number($('lng').value),
      region: $('region').value.trim()
    };
    const r = await sikayetCallback(report);
    $('assigned').textContent = 'İlgili birim: ' + r.department + (r.region ? ' · Konum: ' + r.region : '');
    $('receiptCode').value = r.code;
    $('code').value = r.code;
    $('receipt').hidden = false;
    $('report').hidden = true;
    $('submitMsg').textContent = '';
    $('copyMsg').textContent = '';
    $('receiptCode').focus();
  } catch (e) {
    $('submitMsg').textContent = e.message;
  } finally {
    button.disabled = false;
  }
};

$('copyCode').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('receiptCode').value);
    $('copyMsg').textContent = 'Takip numarası panoya kopyalandı.';
  } catch {
    $('receiptCode').select();
    $('copyMsg').textContent = 'Numara seçildi, Ctrl+C ile kopyalayabilirsiniz.';
  }
};

$('again').onclick = () => {
  $('receipt').hidden = true;
  $('report').hidden = false;
  $('report').reset();
  $('route').textContent = '';
  $('mapNote').textContent = '';
  $('boundaryStatus').hidden = true;
  secilenKonum = null;
  if (marker) { marker.remove(); marker = null; }
  setTimeout(() => map.invalidateSize(), 60);
};

async function lookup() {
  $('result').replaceChildren();
  $('trackMsg').textContent = 'Sorgulanıyor…';
  try {
    const r = await api('track/' + encodeURIComponent($('code').value.trim().toUpperCase()));
    const list = element('ol', '');
    for (const event of r.events) {
      const actorPart = event.actor ? ` · işlem yapan: ${event.actor}` : '';
      list.append(element('li', `${event.status} · ${time(event.at)}${actorPart}`));
    }
    const meta = [r.category, r.department, r.region].filter(Boolean).join(' · ');
    $('result').replaceChildren(
      element('h2', r.status),
      element('p', meta),
      element('h3', 'İşlem geçmişi'),
      list
    );
    $('trackMsg').textContent = '';
  } catch (e) {
    $('trackMsg').textContent = e.message;
  }
}
$('openTrack').onclick = () => { $('code').value = $('receiptCode').value; lookup(); };
$('lookup').onsubmit = e => { e.preventDefault(); lookup(); };

function staffHeaders() {
  return {Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json'};
}

function inferStaffSessionFromRows(enteredUser) {
  const normalizedUser = (enteredUser || '').trim();
  const distinctDepts = [...new Set(rows.map(item => item.department).filter(Boolean))];
  if (distinctDepts.length === 1 && normalizedUser !== 'koordinator' && normalizedUser !== 'admin') {
    staffDepartment = distinctDepts[0];
    staffRole = 'staff';
    staffUsername = normalizedUser || UNIT_TO_SLUG[staffDepartment] || staffDepartment;
  } else {
    staffDepartment = '';
    staffRole = 'admin';
    staffUsername = normalizedUser || 'koordinator';
  }
}

function updateStaffSessionBar() {
  const userLabel = staffUsername || 'koordinator';
  const scopeLabel = staffDepartment
    ? `Birim: ${staffDepartment} (Birim Hesabı)`
    : 'Tüm Birimler (Genel Koordinatör / Admin)';
  $('staffBadge').textContent = `👤 Aktif oturum: ${userLabel} · ${scopeLabel}`;
  $('staffScopeHint').textContent = staffDepartment
    ? 'Yalnızca kendi biriminize ait başvuruları görüntüleyip güncelleyebilirsiniz; diğer birimler 403 ile engellenir.'
    : 'Tüm birimleri görüntüleyebilir, durum güncelleyebilir ve başvuruları doğru müdürlüğe aktarabilirsiniz.';
  if (staffDepartment) {
    $('unit').value = staffDepartment;
    $('unit').disabled = true;
  } else {
    $('unit').disabled = false;
  }
}

function priorityBand(score) {
  if (score >= 70) return {cls: 'high', color: '#c62828'};
  if (score >= 40) return {cls: 'mid', color: '#d97706'};
  return {cls: 'low', color: '#15803d'};
}

function drawQueue() {
  $('queue').replaceChildren();
  ensureStaffMap();
  staffMarkersLayer.clearLayers();

  const filtered = rows.filter(r => !$('unit').value || r.department === $('unit').value);
  const bounds = [];

  for (const r of filtered) {
    const band = priorityBand(r.score);
    const card = element('article', '');
    card.className = 'ticket';
    card.id = 'ticket-' + r.code;

    const sourceLabel = r.model && r.source === 'LLM' ? `${r.source} (${r.model})` : r.source;
    const tag = element('span', `Öncelik ${r.score}/100 · ${sourceLabel}`);
    tag.className = 'tag ' + band.cls;

    const meta = [r.department, r.region || `${r.lat}, ${r.lng}`, time(r.created)].filter(Boolean).join(' · ');

    const actions = element('div', '');
    actions.className = 'ticket-actions';

    const showOnMap = element('button', '📍 Haritada Göster');
    showOnMap.type = 'button';
    showOnMap.className = 'light';
    showOnMap.onclick = () => {
      staffMap.flyTo([r.lat, r.lng], 15, {duration: 0.6});
      $('staffMap').scrollIntoView({behavior: 'smooth', block: 'center'});
    };
    actions.append(showOnMap);

    const extLink = element('a', 'OpenStreetMap ↗');
    extLink.href = `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=17/${r.lat}/${r.lng}`;
    extLink.target = '_blank';
    extLink.rel = 'noreferrer';
    actions.append(extLink);

    const next = config.statuses[config.statuses.indexOf(r.status) + 1];
    if (next) {
      const button = element('button', 'İlerlet → ' + next);
      button.onclick = async () => {
        button.disabled = true;
        try {
          await api('staff/' + r.code, {
            method: 'PATCH',
            headers: staffHeaders(),
            body: JSON.stringify({previous: r.status, status: next})
          });
          $('staffMsg').textContent = `${r.code} durumu "${next}" olarak güncellendi.`;
          await refresh();
        } catch (e) {
          $('staffMsg').textContent = e.status === 403
            ? 'Yetkisiz işlem (403): Başka bir birime ait kaydı güncelleyemezsiniz.'
            : e.message;
          button.disabled = false;
        }
      };
      actions.append(button);
    }

    const reassignRow = element('div', '');
    reassignRow.className = 'reassign-row';
    const reassignLabel = element('label', 'Birim yeniden ata:');
    const reassignSelect = document.createElement('select');
    reassignSelect.setAttribute('aria-label', `${r.code} için yeni birim seç`);
    for (const [cat, unit] of Object.entries(config.departments)) {
      const opt = new Option(`${unit} (${cat})`, unit);
      opt.dataset.category = cat;
      if (unit === r.department) opt.selected = true;
      reassignSelect.add(opt);
    }
    const reassignBtn = element('button', 'Birime Aktar');
    reassignBtn.type = 'button';
    reassignBtn.className = 'mini-btn';
    reassignBtn.onclick = async () => {
      const selectedOpt = reassignSelect.selectedOptions[0];
      const targetDepartment = reassignSelect.value;
      const targetCategory = selectedOpt?.dataset.category || r.category;
      if (targetDepartment === r.department) {
        $('staffMsg').textContent = 'Başvuru zaten seçili birimde.';
        return;
      }
      reassignBtn.disabled = true;
      try {
        await api(`staff/${r.code}/reassign`, {
          method: 'PATCH',
          headers: staffHeaders(),
          body: JSON.stringify({category: targetCategory, department: targetDepartment})
        });
        $('staffMsg').textContent = `${r.code} başvurusu ${targetDepartment} birimine aktarıldı.`;
        await refresh();
      } catch (e) {
        $('staffMsg').textContent = e.status === 403
          ? 'Yetkisiz işlem (403): Bu başvuruyu başka birime aktarma yetkiniz yok.'
          : e.message;
      } finally {
        reassignBtn.disabled = false;
      }
    };
    reassignRow.append(reassignLabel, reassignSelect, reassignBtn);

    card.append(
      tag,
      element('h2', r.category + ' · ' + r.kind),
      element('p', r.description),
      element('small', meta),
      element('small', r.reason),
      element('small', r.code + ' · ' + r.status),
      actions,
      reassignRow
    );
    $('queue').append(card);

    if (Number.isFinite(r.lat) && Number.isFinite(r.lng)) {
      const m = L.circleMarker([r.lat, r.lng], {
        radius: 9,
        color: '#fff',
        weight: 2.5,
        fillColor: band.color,
        fillOpacity: 0.92
      }).addTo(staffMarkersLayer);

      m.bindPopup(
        `<strong>${r.category} (${r.score}/100)</strong><br>${r.region || ''}<br><small>${r.status} · ${sourceLabel}</small>`
      );
      m.on('click', () => {
        for (const el of document.querySelectorAll('.ticket.highlight')) el.classList.remove('highlight');
        card.classList.add('highlight');
        card.scrollIntoView({behavior: 'smooth', block: 'nearest'});
      });
      bounds.push([r.lat, r.lng]);
    }
  }

  if (bounds.length > 0) {
    staffMap.fitBounds(bounds, {padding: [35, 35], maxZoom: 14});
  } else {
    staffMap.setView(ADANA_CENTER, 12);
    $('queue').append(element('p', 'Bu görünümde başvuru yok.'));
  }
}

async function refresh() {
  const payload = await api('staff', {headers: staffHeaders()});
  if (Array.isArray(payload)) {
    rows = payload;
    inferStaffSessionFromRows($('staffUser').value);
  } else {
    rows = payload.items || [];
    staffDepartment = payload.staff?.department || '';
    staffRole = payload.staff?.role || (staffDepartment ? 'staff' : 'admin');
    staffUsername = payload.staff?.username || $('staffUser').value.trim() || (staffDepartment ? UNIT_TO_SLUG[staffDepartment] : 'koordinator');
  }
  $('loginBox').hidden = true;
  $('desk').hidden = false;
  updateStaffSessionBar();
  drawQueue();
}

$('login').onsubmit = async e => {
  e.preventDefault();
  secret = $('password').value;
  staffDepartment = '';
  staffRole = '';
  staffUsername = $('staffUser').value.trim();
  try {
    await refresh();
    $('password').value = '';
    $('staffMsg').textContent = '';
  } catch (err) {
    $('staffMsg').textContent = err.message;
    secret = '';
    staffUsername = '';
    staffDepartment = '';
    staffRole = '';
  }
};

$('refresh').onclick = () => refresh().then(() => $('staffMsg').textContent = '').catch(e => $('staffMsg').textContent = e.message);

$('reorderBtn').onclick = async () => {
  $('reorderBtn').disabled = true;
  $('staffMsg').textContent = 'Başvurular öncelik puanına göre yeniden analiz ediliyor…';
  try {
    const payload = await api('staff/reorder', {method: 'POST', headers: staffHeaders(), body: '{}'});
    rows = Array.isArray(payload) ? payload : (payload.items || []);
    $('staffMsg').textContent = 'Öncelik sıralaması güncellendi.';
    drawQueue();
  } catch (e) {
    $('staffMsg').textContent = e.message;
  } finally {
    $('reorderBtn').disabled = false;
  }
};

$('unit').onchange = drawQueue;

$('logout').onclick = () => {
  secret = '';
  staffUsername = '';
  staffDepartment = '';
  staffRole = '';
  rows = [];
  $('desk').hidden = true;
  $('loginBox').hidden = false;
  $('queue').replaceChildren();
  $('staffMsg').textContent = '';
  $('unit').disabled = false;
  $('unit').value = '';
};
