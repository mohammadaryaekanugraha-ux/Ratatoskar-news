// ==========================================
// INISIALISASI PLUGIN PETA (LEAFLET JS)
// Ratatoskar News – Kantor Redaksi
// Semua tile 100% gratis, tanpa API Key,
// kompatibel dengan file:// (lokal)
// ==========================================

function initMap() {
  const mapEl = document.getElementById('map');
  if (!mapEl) return;

  // Hapus instance lama agar tidak double-init
  if (window._leafletMap) {
    window._leafletMap.remove();
    window._leafletMap = null;
  }

  // Koordinat Kantor Redaksi – Jakarta Pusat (Monas)
  const lat = -6.1754;
  const lng = 106.8272;

  // ── Layer 1: Peta Jalan – Google Maps Road ───────────────────────
  // lyrs=m  → peta jalan standar Google (tanpa API Key)
  const petaJalan = L.tileLayer(
    'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    {
      subdomains: '0123',
      maxZoom: 20,
      attribution: '&copy; <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer">Google Maps</a>',
    }
  );

  // ── Layer 2: Satelit – Google Maps Hybrid ────────────────────────
  // lyrs=y  → citra satelit + nama jalan & tempat (tanpa API Key)
  const satelit = L.tileLayer(
    'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    {
      subdomains: '0123',
      maxZoom: 20,
      attribution: '&copy; <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer">Google Maps</a>',
    }
  );

  // ── Inisialisasi peta (default: peta jalan ESRI) ─────────────────
  const map = L.map('map', {
    center: [lat, lng],
    zoom: 15,
    maxZoom: 20,
    zoomControl: true,
    layers: [petaJalan],
    attributionControl: true,
  });

  // Simpan referensi global
  window._leafletMap   = map;
  window._layerJalan   = petaJalan;
  window._layerSatelit = satelit;
  window._activeLayer  = 'jalan';

  // ── Custom Layer Toggle Control dengan ikon layers-2x.png ─────────
  const LayerToggle = L.Control.extend({
    options: { position: 'topright' },

    onAdd: function () {
      const container = L.DomUtil.create('div', 'leaflet-layer-toggle');

      // Tombol ikon
      const btn = L.DomUtil.create('button', 'layer-toggle-btn', container);
      btn.title = 'Pilih Tampilan Peta';
      btn.innerHTML =
        '<img src="images/layers-2x.png" alt="Layers" width="20" height="20" ' +
        'onerror="this.style.display=\'none\';this.parentElement.textContent=\'🗂️\';">';

      // Panel dropdown (tersembunyi awal)
      const panel = L.DomUtil.create('div', 'layer-panel', container);
      panel.style.display = 'none';

      // Opsi – Peta Jalan
      const optJalan = L.DomUtil.create('div', 'layer-option active', panel);
      optJalan.innerHTML = '🗺️&nbsp; Peta Jalan';

      // Opsi – Satelit
      const optSatelit = L.DomUtil.create('div', 'layer-option', panel);
      optSatelit.innerHTML = '🛰️&nbsp; Satelit';

      // Toggle buka/tutup panel
      L.DomEvent.on(btn, 'click', function (e) {
        L.DomEvent.stopPropagation(e);
        panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
      });

      // Pilih Peta Jalan
      L.DomEvent.on(optJalan, 'click', function (e) {
        L.DomEvent.stopPropagation(e);
        if (window._activeLayer !== 'jalan') {
          map.removeLayer(window._layerSatelit);
          map.addLayer(window._layerJalan);
          window._activeLayer = 'jalan';
          optJalan.classList.add('active');
          optSatelit.classList.remove('active');
        }
        panel.style.display = 'none';
      });

      // Pilih Satelit
      L.DomEvent.on(optSatelit, 'click', function (e) {
        L.DomEvent.stopPropagation(e);
        if (window._activeLayer !== 'satelit') {
          map.removeLayer(window._layerJalan);
          map.addLayer(window._layerSatelit);
          window._activeLayer = 'satelit';
          optSatelit.classList.add('active');
          optJalan.classList.remove('active');
        }
        panel.style.display = 'none';
      });

      // Tutup panel bila klik di luar kontrol
      L.DomEvent.on(document, 'click', function () {
        panel.style.display = 'none';
      });
      L.DomEvent.disableClickPropagation(container);

      return container;
    }
  });

  new LayerToggle().addTo(map);

  // ── Marker Kantor Redaksi ──────────────────────────────────────────
  const marker = L.marker([lat, lng]).addTo(map);
  marker.bindPopup(
    '<div style="text-align:center;font-family:inherit;min-width:170px;padding:4px 0;">' +
      '<strong style="font-size:14px;color:#d00000;">📰 Ratatoskar News</strong><br>' +
      '<span style="font-size:12px;color:#333;font-weight:600;">Kantor Redaksi</span><br>' +
      '<span style="font-size:11px;color:#666;">Jl. Merdeka Barat, Jakarta Pusat</span><br>' +
      '<span style="font-size:11px;color:#888;">DKI Jakarta, Indonesia</span>' +
    '</div>'
  ).openPopup();

  // ── Pastikan tile muncul setelah kontainer di-layout ──────────────
  requestAnimationFrame(function () {
    setTimeout(function () {
      map.invalidateSize();
    }, 300);
  });
}

// Jalankan setelah DOM siap
document.addEventListener('DOMContentLoaded', initMap);

// Perbaiki ukuran peta saat window di-resize
window.addEventListener('resize', function () {
  if (window._leafletMap) window._leafletMap.invalidateSize();
});
