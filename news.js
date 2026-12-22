/* UI rendering and interactions for Ratatoskar News. */

const {
  totalSlides: TOTAL_SLIDE,
  totalGrid: TOTAL_GRID,
  totalSidebar: TOTAL_SIDEBAR,
  defaultQuery: DEFAULT_NEWS_QUERY,
  fallbackImages: FALLBACK_IMAGES,
  categoryImageMap: CAT_IMG_MAP,
  categoryCacheKeywords: CATEGORY_CACHE_KEYWORDS,
} = window.RatatoskarNewsConfig;
const {
  fetchNews,
  readNewsCache,
  getCategoryRelevantItems,
  getRecentItems,
} = window.RatatoskarNewsService;
let currentQuery = DEFAULT_NEWS_QUERY;
let latestNewsRequestId = 0;

// ── Utilitas ──────────────────────────────────────────
function escHtml(s) {
  if (!s) return '';
  return String(s)
    .replace(/&amp;/g,  '&')
    .replace(/&lt;/g,   '<')
    .replace(/&gt;/g,   '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g,  "'");
}

function timeAgo(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return '';
  const diff = Math.floor((Date.now() - d) / 1000);
  if (diff < 60)    return 'Baru saja';
  if (diff < 3600)  return Math.floor(diff / 60) + ' menit lalu';
  if (diff < 86400) return Math.floor(diff / 3600) + ' jam lalu';
  return Math.floor(diff / 86400) + ' hari lalu';
}

// Hash deterministik dari string → integer
function strHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

// Ambil gambar fallback yang konsisten berdasarkan judul
function getFallbackImage(title, index) {
  const indices = CAT_IMG_MAP[currentQuery] || [];
  if (indices[index] !== undefined) return FALLBACK_IMAGES[indices[index]];
  return FALLBACK_IMAGES[strHash(title) % FALLBACK_IMAGES.length];
}

// Ekstrak gambar dari konten RSS – Google News biasanya tidak punya gambar,
// sehingga kita langsung pakai gambar fallback Unsplash yang konsisten & berkualitas.
function extractImage(item, index) {
  if (item._img) return item._img;

  // Coba dulu dari content:encoded atau description
  const rawDesc = (item.querySelector('description') || {}).textContent || '';
  const rawEnc  = item.getElementsByTagNameNS('*', 'encoded')[0]?.textContent || '';
  const raw     = rawEnc || rawDesc;

  // Cari URL gambar di dalam teks RSS
  const imgMatch = raw.match(/src=["'](https?:\/\/[^"']+\.(jpg|jpeg|png|webp)[^"']*)/i);
  if (imgMatch && imgMatch[1]) return imgMatch[1];

  // Coba media:content atau enclosure
  const media = item.querySelector('content[medium="image"], content[url]');
  if (media) {
    const url = media.getAttribute('url') || media.getAttribute('src');
    if (url) return url;
  }
  const encl = item.querySelector('enclosure[type^="image"]');
  if (encl && encl.getAttribute('url')) return encl.getAttribute('url');

  // Fallback: gambar Unsplash berkualitas
  const title = (item.querySelector('title') || {}).textContent || '';
  return getFallbackImage(title, index);
}

// Ambil nama sumber berita
function extractSource(item) {
  const src = item.querySelector('source');
  return src ? src.textContent : 'Google News';
}

// ── Render Slider (Swiper Hero) ───────────────────────
function renderSlider(items) {
  const wrapper = document.getElementById('slider-wrapper');
  if (!wrapper) return;

  const slides = items.slice(0, TOTAL_SLIDE);
  wrapper.innerHTML = slides.map((item, i) => {
    const title   = escHtml((item.querySelector('title') || {}).textContent || 'Tanpa Judul');
    const link    = (item.querySelector('link') || {}).textContent || '#';
    const pubDate = timeAgo((item.querySelector('pubDate') || {}).textContent || '');
    const source  = extractSource(item);
    const img     = extractImage(item, i);
    const safeId  = 'slide_' + i + '_' + strHash(title);

    return `
      <div class="swiper-slide" onclick="window.open('${link.replace(/'/g,"\\'")}','_blank')" style="cursor:pointer;">
        <img id="${safeId}"
             src="${img}"
             alt="${title.replace(/"/g,'&quot;')}"
             style="width:100%;height:100%;object-fit:cover;"
             onerror="this.onerror=null;this.src='${FALLBACK_IMAGES[i % FALLBACK_IMAGES.length]}';">
        <div class="slide-overlay">
          <span class="slide-cat">🔴 Headline</span>
          <h4 class="fw-bold mb-1">${title}</h4>
          <p class="slide-source mb-0">📰 ${source}&nbsp;•&nbsp;${pubDate}</p>
        </div>
      </div>`;
  }).join('');

  // Reinisialisasi Swiper setelah slide di‑render
  if (typeof window.reinitSwiper === 'function') window.reinitSwiper();
}

// ── Render Grid Berita ────────────────────────────────
function renderGrid(items, startIdx = 0) {
  const container = document.getElementById('news-container');
  if (!container) return;

  const cards = items.slice(startIdx, startIdx + TOTAL_GRID);
  if (!cards.length) { container.innerHTML = '<div class="col-12"><p class="text-muted">Tidak ada artikel.</p></div>'; return; }

  container.innerHTML = cards.map((item, i) => {
    const title   = escHtml((item.querySelector('title') || {}).textContent || 'Tanpa Judul');
    const link    = (item.querySelector('link') || {}).textContent || '#';
    const pubDate = timeAgo((item.querySelector('pubDate') || {}).textContent || '');
    const source  = extractSource(item);
    const img     = extractImage(item, startIdx + i);

    return `
      <div class="col-md-6">
        <div class="card news-card h-100">
          <img src="${img}"
               class="card-img-top"
               alt="${title.replace(/"/g,'&quot;')}"
               style="height:180px;object-fit:cover;"
               onerror="this.onerror=null;this.src='${FALLBACK_IMAGES[(startIdx + i) % FALLBACK_IMAGES.length]}';">
          <div class="card-body">
            <span class="news-cat-badge">📌 Berita</span>
            <h5 class="card-title">${title}</h5>
            <div class="news-meta">
              <span>📰 ${source} • ${pubDate}</span>
              <a href="${link}" target="_blank" class="btn-baca">Baca →</a>
            </div>
          </div>
        </div>
      </div>`;
  }).join('');
}

function renderNewsResults(items) {
  const sliderCount = items.length > 1
    ? Math.min(TOTAL_SLIDE, items.length - 1)
    : items.length;
  renderSlider(items.slice(0, sliderCount));
  renderGrid(items, sliderCount < items.length ? sliderCount : 0);
}

// ── Render Sidebar Berita ─────────────────────────────
function renderSidebar(items) {
  const sidebar = document.getElementById('sidebar-news');
  if (!sidebar) return;

  const list = items.slice(0, TOTAL_SIDEBAR);
  sidebar.innerHTML = list.map((item, i) => {
    const title   = escHtml((item.querySelector('title') || {}).textContent || 'Tanpa Judul');
    const link    = (item.querySelector('link') || {}).textContent || '#';
    const pubDate = timeAgo((item.querySelector('pubDate') || {}).textContent || '');
    const source  = extractSource(item);
    const img     = extractImage(item, i);

    return `
      <a href="${link}" target="_blank" class="sidebar-news-item">
        <img src="${img}"
             alt="${title.replace(/"/g,'&quot;')}"
             onerror="this.onerror=null;this.src='${FALLBACK_IMAGES[i % FALLBACK_IMAGES.length]}';">
        <div>
          <div class="s-title">${title}</div>
          <div class="s-meta">📰 ${source} • ${pubDate}</div>
        </div>
      </a>`;
  }).join('');
}

// ── Update News Ticker (Navbar) ───────────────────────
function updateTicker(items) {
  const ticker = document.getElementById('navbar-ticker');
  if (!ticker || !items.length) return;
  const titles = items.slice(0, 8).map(item =>
    escHtml((item.querySelector('title') || {}).textContent || '')
  );
  ticker.innerHTML = `<span>${titles.join(' &nbsp;|&nbsp; ')}</span>`;
}

// ── Update Judul Seksi ────────────────────────────────
function escapeAttrAndText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatArchiveDate(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return '-';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function renderArchiveTable(items, query) {
  const tableEl = document.getElementById('tabelArsipBerita');
  if (!tableEl || !items || !items.length) return;

  const categoryLabel = escapeAttrAndText(formatNewsQueryLabel(query));
  const archiveItems = items.slice(0, 25);

  const rows = archiveItems.map((item, idx) => {
    const rawTitle = escHtml((item.querySelector('title') || {}).textContent || 'Tanpa Judul');
    const rawLink = (item.querySelector('link') || {}).textContent || '#';
    const safeTitle = escapeAttrAndText(rawTitle);
    const safeLink = /^https?:\/\//i.test(rawLink) ? escapeAttrAndText(rawLink) : '#';
    const dateText = formatArchiveDate((item.querySelector('pubDate') || {}).textContent || '');
    const titleCell = safeLink !== '#'
      ? `<a href="${safeLink}" target="_blank" rel="noopener noreferrer" class="text-decoration-none fw-semibold text-dark">${safeTitle}</a>`
      : safeTitle;

    return [idx + 1, titleCell, categoryLabel, dateText];
  });

  if (window.__arsipTable) {
    window.__arsipTable.clear().rows.add(rows).draw();
    return;
  }

  const tbody = tableEl.querySelector('tbody');
  if (tbody) {
    tbody.innerHTML = rows.map(row => `
      <tr>
        <td>${row[0]}</td>
        <td>${row[1]}</td>
        <td>${row[2]}</td>
        <td>${row[3]}</td>
      </tr>`).join('');
  }
}

function formatNewsQueryLabel(query) {
  const normalized = (query || DEFAULT_NEWS_QUERY).toLowerCase().trim();
  const aliases = {
    'berita indonesia terbaru': 'Berita Indonesia Terbaru',
    'berita terkini indonesia': 'Berita Indonesia Terbaru',
    'teknologi': 'Teknologi',
    'olahraga indonesia': 'Olahraga',
    'ekonomi bisnis': 'Ekonomi',
    'hiburan selebriti': 'Hiburan',
    'politik nasional': 'Politik',
    'sains kesehatan': 'Sains',
    'pendidikan kampus': 'Pendidikan',
    'sosial indonesia': 'Sosial',
    'indonesia': 'Indonesia',
  };
  return aliases[normalized] || normalized.split(' ').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function updateSectionTitle(query) {
  const el = document.getElementById('news-section-title');
  if (el) el.textContent = 'Berita: ' + formatNewsQueryLabel(query);
}

// ── Perbaiki ukuran peta Leaflet ──────────────────────
function fixMapSize() {
  // Leaflet perlu invalidateSize() setelah kontainer selesai di-layout
  requestAnimationFrame(() => {
    setTimeout(() => {
      if (window._leafletMap) {
        window._leafletMap.invalidateSize();
      }
    }, 350);
  });
}

// ── Load Semua Berita ─────────────────────────────────
async function loadNews(query) {
  currentQuery = query;
  const requestId = ++latestNewsRequestId;
  updateSectionTitle(query);

  // Spinner on
  const spinner = document.getElementById('news-spinner');
  if (spinner) spinner.classList.remove('d-none');

  // Reset grid ke skeleton
  const container = document.getElementById('news-container');
  if (container) {
    container.innerHTML = Array(4).fill(0).map(() => `
      <div class="col-md-6">
        <div class="card news-card skeleton-card h-100">
          <div class="skeleton skeleton-img"></div>
          <div class="card-body">
            <div class="skeleton skeleton-text mb-2"></div>
            <div class="skeleton skeleton-text short"></div>
          </div>
        </div>
      </div>`).join('');
  }

  try {
    const result = await fetchNews(query);
    if (requestId !== latestNewsRequestId) return;
    const { items } = result;

    renderNewsResults(items);
    renderSidebar(items);
    updateTicker(items);
    renderArchiveTable(items, query);
    if (result.usedGeneralFeed && container) container.insertAdjacentHTML('afterbegin', `
      <div class="col-12">
        <div class="alert alert-info">
          Berita kategori ${formatNewsQueryLabel(query)} sedang bermasalah. Berita terkini Indonesia ditampilkan sementara.
        </div>
      </div>`);
    fixMapSize();

  } catch (err) {
    if (requestId !== latestNewsRequestId) return;
    console.warn('Ratatoskar News – Error:', err.message);
    const cachedItems = readNewsCache(query);
    const isSocialCategory = (query || '').toLowerCase().trim() === 'sosial indonesia';
    const categoryCacheItems = isSocialCategory
      ? getRecentItems(cachedItems, window.RatatoskarNewsConfig.socialNewsMaxAge)
      : cachedItems;
    const relevantCategoryItems = getCategoryRelevantItems(categoryCacheItems, query);
    const hasCategoryFilter = Object.prototype.hasOwnProperty.call(
      CATEGORY_CACHE_KEYWORDS,
      (query || '').toLowerCase().trim(),
    );
    const categoryItems = hasCategoryFilter ? relevantCategoryItems : cachedItems;
    const generalCachedItems = categoryItems.length ? [] : readNewsCache(DEFAULT_NEWS_QUERY);
    const recentGeneralItems = isSocialCategory
      ? getRecentItems(generalCachedItems, window.RatatoskarNewsConfig.socialNewsMaxAge)
      : generalCachedItems;
    const relevantGeneralItems = getCategoryRelevantItems(recentGeneralItems, query);
    const itemsToShow = categoryItems.length ? categoryItems : relevantGeneralItems;
    if (itemsToShow.length) {
      renderNewsResults(itemsToShow);
      renderSidebar(itemsToShow);
      updateTicker(itemsToShow);
      renderArchiveTable(itemsToShow, query);
      fixMapSize();
      return;
    }
    if (container) container.innerHTML = `
      <div class="col-12">
        <div class="alert alert-warning">
          <strong>⚠️ Berita terbaru sedang tidak tersedia.</strong><br>
          <small>Silakan coba lagi beberapa saat.</small>
        </div>
      </div>`;
    const sidebar = document.getElementById('sidebar-news');
    if (sidebar) sidebar.innerHTML = '<p class="text-muted text-center mb-0">Berita populer sementara tidak tersedia.</p>';
    const ticker = document.getElementById('navbar-ticker');
    if (ticker) ticker.innerHTML = '<span>Berita sementara tidak tersedia</span>';
    // Tetap render gambar fallback untuk slider bila gagal
    renderSliderFallback();
  } finally {
    if (spinner && requestId === latestNewsRequestId) spinner.classList.add('d-none');
  }
}

// Render slider dengan gambar Unsplash saja (fallback total)
function renderSliderFallback() {
  const wrapper = document.getElementById('slider-wrapper');
  if (!wrapper) return;
  const headlines = [
    'Berita Terbaru – Ratatoskar News',
    'Update Teknologi & Inovasi',
    'Olahraga Nasional & Internasional',
    'Ekonomi & Bisnis Indonesia',
    'Sains, Kesehatan & Pendidikan',
  ];
  wrapper.innerHTML = headlines.map((h, i) => `
    <div class="swiper-slide">
      <img src="${FALLBACK_IMAGES[i]}" alt="${h}" style="width:100%;height:100%;object-fit:cover;">
      <div class="slide-overlay">
        <span class="slide-cat">📰 Ratatoskar News</span>
        <h4 class="fw-bold mb-1">${h}</h4>
        <p class="slide-source mb-0">Sambungkan internet untuk berita terkini</p>
      </div>
    </div>`).join('');
  if (typeof window.reinitSwiper === 'function') window.reinitSwiper();
}

// ── Inisialisasi ──────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Tombol kategori
  document.querySelectorAll('.btn-kategori').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-kategori').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadNews(btn.dataset.q);
    });
  });

  // Load awal
  loadNews(currentQuery);

  // Auto-refresh setiap 5 menit
  setInterval(() => loadNews(currentQuery), 5 * 60 * 1000);
});
