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
  getPopularNewsFromSupabase,
  incrementNewsView,
  searchNewsInSupabase,
  getCategoryCountsFromSupabase,
  readNewsCache,
  getCategoryRelevantItems,
  getRecentItems,
} = window.RatatoskarNewsService;
let currentQuery = DEFAULT_NEWS_QUERY;
let latestNewsRequestId = 0;
let activeItems = [];
let popularItems = [];
let activeSearchKeyword = '';
let currentGridStartIdx = 0;
let currentGridVisibleCount = TOTAL_GRID;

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
  const directImg = getSafeExternalUrl(item._img);
  if (directImg) return directImg;

  // Coba dulu dari content:encoded atau description
  const rawDesc = (item.querySelector('description') || {}).textContent || '';
  const rawEnc  = item.getElementsByTagNameNS('*', 'encoded')[0]?.textContent || '';
  const raw     = rawEnc || rawDesc;

  // Cari URL gambar di dalam teks RSS
  const imgMatch = raw.match(/src=["'](https?:\/\/[^"']+\.(jpg|jpeg|png|webp)[^"']*)/i);
  if (imgMatch && imgMatch[1]) {
    const safeMatched = getSafeExternalUrl(imgMatch[1]);
    if (safeMatched) return safeMatched;
  }

  // Coba media:content atau enclosure
  const media = item.querySelector('content[medium="image"], content[url]');
  if (media) {
    const safeMedia = getSafeExternalUrl(media.getAttribute('url') || media.getAttribute('src'));
    if (safeMedia) return safeMedia;
  }
  const encl = item.querySelector('enclosure[type^="image"]');
  if (encl) {
    const safeEncl = getSafeExternalUrl(encl.getAttribute('url'));
    if (safeEncl) return safeEncl;
  }

  // Fallback: gambar Unsplash berkualitas
  const title = (item.querySelector('title') || {}).textContent || '';
  return getFallbackImage(title, index);
}

// Ambil nama sumber berita
function extractSource(item) {
  const src = item.querySelector('source');
  return src ? src.textContent : 'Google News';
}

function stripHtml(html) {
  if (!html) return '';
  return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function getSafeExternalUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  return /^https?:\/\//i.test(value) ? value : '';
}

function shouldOpenDetailModal(item) {
  if (!item) return true;
  const rawLink = (item.querySelector('link') || {}).textContent || '';
  return item._sourceQuery === 'supabase' || !getSafeExternalUrl(rawLink);
}

function formatFullDate(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return '';
  try {
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return formatArchiveDate(dateStr);
  }
}

function openArticleModal(item, fallbackIdx = 0) {
  const modalEl = document.getElementById('articleDetailModal');
  if (!modalEl || !item || typeof bootstrap === 'undefined') return;

  const title = escHtml((item.querySelector('title') || {}).textContent || 'Tanpa Judul');
  const source = extractSource(item);
  const pubDateRaw = (item.querySelector('pubDate') || {}).textContent || '';
  const pubDateText = formatFullDate(pubDateRaw) || timeAgo(pubDateRaw);
  const rawDesc = (item.querySelector('description') || {}).textContent || '';
  const cleanDesc = stripHtml(escHtml(rawDesc)) || 'Ringkasan berita belum tersedia. Tambahkan isi berita melalui tombol Kelola atau langsung di tabel public.news pada Supabase.';
  const img = extractImage(item, fallbackIdx);
  const categoryLabel = formatNewsQueryLabel(item._category || currentQuery);
  const externalUrl = getSafeExternalUrl((item.querySelector('link') || {}).textContent || '');

  const titleEl = document.getElementById('articleDetailModalLabel');
  const catEl = document.getElementById('detail-category');
  const metaEl = document.getElementById('detail-meta');
  const imgEl = document.getElementById('detail-image');
  const descEl = document.getElementById('detail-description');
  const linkEl = document.getElementById('detail-external-link');

  if (titleEl) titleEl.textContent = title;
  if (catEl) catEl.textContent = categoryLabel;
  if (metaEl) {
    const viewText = item._sourceQuery === 'supabase' ? ` • 👁 ${Number(item._views || 0).toLocaleString('id-ID')} dibaca` : '';
    metaEl.textContent = (pubDateText ? `${source} • ${pubDateText}` : source) + viewText;
  }
  if (imgEl) {
    imgEl.src = img;
    imgEl.alt = title;
    imgEl.onerror = function () {
      this.onerror = null;
      this.src = FALLBACK_IMAGES[fallbackIdx % FALLBACK_IMAGES.length];
    };
  }
  if (descEl) descEl.textContent = cleanDesc;
  if (linkEl) {
    if (externalUrl) {
      linkEl.href = externalUrl;
      linkEl.classList.remove('d-none');
    } else {
      linkEl.href = '#';
      linkEl.classList.add('d-none');
    }
  }

  bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

function trackArticleView(item) {
  if (!item || item._sourceQuery !== 'supabase' || item._id === null || item._id === undefined) {
    return;
  }
  const articleId = item._id;
  item._views = (Number(item._views) || 0) + 1;
  const metaEl = document.getElementById('detail-meta');
  if (metaEl) {
    const source = extractSource(item);
    const pubDateRaw = (item.querySelector('pubDate') || {}).textContent || '';
    const pubDateText = formatFullDate(pubDateRaw) || timeAgo(pubDateRaw);
    metaEl.textContent = `${pubDateText ? `${source} • ${pubDateText}` : source} • 👁 ${item._views.toLocaleString('id-ID')} dibaca`;
  }

  incrementNewsView(articleId).then(({ views }) => {
    if (views !== null && Number.isFinite(views)) {
      item._views = views;
      if (metaEl && document.getElementById('articleDetailModal')?.classList.contains('show')) {
        const source = extractSource(item);
        const pubDateRaw = (item.querySelector('pubDate') || {}).textContent || '';
        const pubDateText = formatFullDate(pubDateRaw) || timeAgo(pubDateRaw);
        metaEl.textContent = `${pubDateText ? `${source} • ${pubDateText}` : source} • 👁 ${views.toLocaleString('id-ID')} dibaca`;
      }
      refreshPopularSidebar();
      refreshCategoryChart();
    }
  });
}

function handleArticleOpen(index, sourceList = 'active') {
  const list = sourceList === 'popular' ? popularItems : activeItems;
  const item = list[index];
  if (!item) return;
  trackArticleView(item);
  const externalUrl = getSafeExternalUrl((item.querySelector('link') || {}).textContent || '');
  if (shouldOpenDetailModal(item) || !externalUrl) {
    openArticleModal(item, index);
    return;
  }
  window.open(externalUrl, '_blank', 'noopener,noreferrer');
}

// ── Render Slider (Swiper Hero) ───────────────────────
function renderSlider(items) {
  const wrapper = document.getElementById('slider-wrapper');
  if (!wrapper) return;

  const slides = items.slice(0, TOTAL_SLIDE);
  wrapper.innerHTML = slides.map((item, i) => {
    const title = escapeAttrAndText(escHtml((item.querySelector('title') || {}).textContent || 'Tanpa Judul'));
    const pubDate = timeAgo((item.querySelector('pubDate') || {}).textContent || '');
    const source = escapeAttrAndText(extractSource(item));
    const img = escapeAttrAndText(extractImage(item, i));
    const safeId = 'slide_' + i + '_' + strHash(title);

    return `
      <div class="swiper-slide" data-article-index="${i}" role="button" tabindex="0" style="cursor:pointer;">
        <img id="${safeId}"
             src="${img}"
             alt="${title}"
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
function updateLoadMoreButton(totalAvailable, shownCount) {
  const wrap = document.getElementById('load-more-wrap');
  const btn = document.getElementById('btn-load-more');
  if (!wrap || !btn) return;

  const remaining = Math.max(0, totalAvailable - shownCount);
  if (remaining > 0) {
    btn.textContent = `Muat Lebih Banyak (${remaining} lagi)`;
    wrap.classList.remove('d-none');
  } else {
    wrap.classList.add('d-none');
  }
}

function renderGrid(items, startIdx = 0, visibleCount = TOTAL_GRID) {
  const container = document.getElementById('news-container');
  if (!container) return;

  currentGridStartIdx = startIdx;
  currentGridVisibleCount = visibleCount;

  const totalAvailable = Math.max(0, items.length - startIdx);
  const cards = items.slice(startIdx, startIdx + visibleCount);
  if (!cards.length) {
    container.innerHTML = '<div class="col-12"><p class="text-muted">Tidak ada artikel.</p></div>';
    updateLoadMoreButton(0, 0);
    return;
  }

  container.innerHTML = cards.map((item, i) => {
    const itemIndex = startIdx + i;
    const title = escapeAttrAndText(escHtml((item.querySelector('title') || {}).textContent || 'Tanpa Judul'));
    const pubDate = timeAgo((item.querySelector('pubDate') || {}).textContent || '');
    const source = escapeAttrAndText(extractSource(item));
    const img = escapeAttrAndText(extractImage(item, itemIndex));
    const catLabel = escapeAttrAndText(formatNewsQueryLabel(item._category || currentQuery));
    const externalUrl = getSafeExternalUrl((item.querySelector('link') || {}).textContent || '');
    const useModal = shouldOpenDetailModal(item) || !externalUrl;
    const actionHtml = useModal
      ? `<button type="button" class="btn-baca" data-article-index="${itemIndex}">Baca →</button>`
      : `<a href="${escapeAttrAndText(externalUrl)}" target="_blank" rel="noopener noreferrer" class="btn-baca" onclick="event.stopPropagation()">Baca →</a>`;

    return `
      <div class="col-md-6">
        <div class="card news-card h-100" data-article-index="${itemIndex}">
          <img src="${img}"
               class="card-img-top"
               alt="${title}"
               style="height:180px;object-fit:cover;"
               onerror="this.onerror=null;this.src='${FALLBACK_IMAGES[itemIndex % FALLBACK_IMAGES.length]}';">
          <div class="card-body d-flex flex-column">
            <div><span class="news-cat-badge">📌 ${catLabel}</span></div>
            <h5 class="card-title flex-grow-1">${title}</h5>
            <div class="news-meta mt-2">
              <span class="text-truncate">📰 ${source} • ${pubDate}</span>
              ${actionHtml}
            </div>
          </div>
        </div>
      </div>`;
  }).join('');

  updateLoadMoreButton(totalAvailable, cards.length);
}

function renderNewsResults(items) {
  activeItems = items;
  currentGridVisibleCount = TOTAL_GRID;
  const sliderCount = items.length > 1
    ? Math.min(TOTAL_SLIDE, items.length - 1)
    : items.length;
  renderSlider(items.slice(0, sliderCount));
  renderGrid(items, sliderCount < items.length ? sliderCount : 0, currentGridVisibleCount);
}

// ── Render Sidebar Berita ─────────────────────────────
function renderSidebar(items, sourceList = 'active') {
  const sidebar = document.getElementById('sidebar-news');
  if (!sidebar) return;

  const list = items.slice(0, TOTAL_SIDEBAR);
  if (sourceList === 'popular') popularItems = list;

  sidebar.innerHTML = list.map((item, i) => {
    const title = escapeAttrAndText(escHtml((item.querySelector('title') || {}).textContent || 'Tanpa Judul'));
    const pubDate = timeAgo((item.querySelector('pubDate') || {}).textContent || '');
    const source = escapeAttrAndText(extractSource(item));
    const img = escapeAttrAndText(extractImage(item, i));
    const externalUrl = getSafeExternalUrl((item.querySelector('link') || {}).textContent || '');
    const useModal = shouldOpenDetailModal(item) || !externalUrl;
    const viewsBadge = item._sourceQuery === 'supabase'
      ? ` • 👁 ${Number(item._views || 0).toLocaleString('id-ID')}`
      : '';
    const listAttr = sourceList === 'popular' ? ' data-article-list="popular"' : '';

    return useModal
      ? `
        <a href="#berita-utama" class="sidebar-news-item" data-article-index="${i}"${listAttr}>
          <img src="${img}"
               alt="${title}"
               onerror="this.onerror=null;this.src='${FALLBACK_IMAGES[i % FALLBACK_IMAGES.length]}';">
          <div>
            <div class="s-title">${title}</div>
            <div class="s-meta">📰 ${source} • ${pubDate}${viewsBadge}</div>
          </div>
        </a>`
      : `
        <a href="${escapeAttrAndText(externalUrl)}" target="_blank" rel="noopener noreferrer" class="sidebar-news-item">
          <img src="${img}"
               alt="${title}"
               onerror="this.onerror=null;this.src='${FALLBACK_IMAGES[i % FALLBACK_IMAGES.length]}';">
          <div>
            <div class="s-title">${title}</div>
            <div class="s-meta">📰 ${source} • ${pubDate}</div>
          </div>
        </a>`;
  }).join('');
}

async function refreshPopularSidebar(fallbackItems) {
  if (typeof getPopularNewsFromSupabase === 'function') {
    const popular = await getPopularNewsFromSupabase(TOTAL_SIDEBAR);
    if (popular && popular.length) {
      renderSidebar(popular, 'popular');
      return;
    }
  }
  if (Array.isArray(fallbackItems) && fallbackItems.length) {
    renderSidebar(fallbackItems, 'active');
  }
}

// ── Update News Ticker (Navbar) ───────────────────────
function updateTicker(items) {
  const ticker = document.getElementById('navbar-ticker');
  if (!ticker || !items.length) return;
  const titles = items.slice(0, 8).map(item =>
    escapeAttrAndText(escHtml((item.querySelector('title') || {}).textContent || ''))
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
    const safeTitle = escapeAttrAndText(rawTitle);
    const externalUrl = getSafeExternalUrl((item.querySelector('link') || {}).textContent || '');
    const useModal = shouldOpenDetailModal(item) || !externalUrl;
    const dateText = formatArchiveDate((item.querySelector('pubDate') || {}).textContent || '');
    const itemCat = escapeAttrAndText(formatNewsQueryLabel(item._category || query));
    const titleCell = useModal
      ? `<a href="#berita-utama" data-article-index="${idx}" class="text-decoration-none fw-semibold text-dark">${safeTitle}</a>`
      : `<a href="${escapeAttrAndText(externalUrl)}" target="_blank" rel="noopener noreferrer" class="text-decoration-none fw-semibold text-dark">${safeTitle}</a>`;

    return [idx + 1, titleCell, itemCat || categoryLabel, dateText];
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

  // Reset grid ke skeleton & sembunyikan tombol Muat Lebih Banyak
  updateLoadMoreButton(0, 0);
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
    refreshPopularSidebar(items);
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

async function refreshCategoryChart() {
  if (typeof window.updateCategoryChart !== 'function' || typeof getCategoryCountsFromSupabase !== 'function') {
    return;
  }
  try {
    const stats = await getCategoryCountsFromSupabase();
    if (!stats) return;
    if (stats.hasViewsColumn && stats.totalViews > 0) {
      window.updateCategoryChart(stats.viewsByCategory, 'Pembaca Real-time', 'views');
    } else {
      window.updateCategoryChart(stats.counts, 'Sinkron Supabase', 'count');
    }
  } catch (err) {
    console.warn('Ratatoskar News – Gagal memperbarui grafik:', err.message);
  }
}

function resetSearchState() {
  activeSearchKeyword = '';
  const input = document.getElementById('news-search-input');
  const clearBtn = document.getElementById('news-search-clear');
  if (input) input.value = '';
  if (clearBtn) clearBtn.classList.add('d-none');
}

async function performSearch(keyword) {
  const cleaned = String(keyword || '').trim();
  const clearBtn = document.getElementById('news-search-clear');
  if (!cleaned) {
    resetSearchState();
    loadNews(currentQuery);
    return;
  }

  activeSearchKeyword = cleaned;
  if (clearBtn) clearBtn.classList.remove('d-none');
  const requestId = ++latestNewsRequestId;

  const titleEl = document.getElementById('news-section-title');
  if (titleEl) titleEl.textContent = `Hasil Pencarian: "${cleaned}"`;

  const spinner = document.getElementById('news-spinner');
  const container = document.getElementById('news-container');
  if (spinner) spinner.classList.remove('d-none');

  try {
    const lower = cleaned.toLowerCase();
    const supabaseMatches = await searchNewsInSupabase(cleaned);
    if (requestId !== latestNewsRequestId) return;

    const seenTitles = new Set(
      supabaseMatches.map(item => (item.querySelector('title') || {}).textContent.toLowerCase().trim()),
    );
    const localMatches = activeItems.filter(item => {
      const title = ((item.querySelector('title') || {}).textContent || '').toLowerCase();
      const desc = ((item.querySelector('description') || {}).textContent || '').toLowerCase();
      const src = ((item.querySelector('source') || {}).textContent || '').toLowerCase();
      const cat = (item._category || '').toLowerCase();
      const matches = title.includes(lower) || desc.includes(lower) || src.includes(lower) || cat.includes(lower);
      return matches && !seenTitles.has(title.trim());
    });

    const combined = [...supabaseMatches, ...localMatches];
    if (!combined.length) {
      updateLoadMoreButton(0, 0);
      if (container) {
        container.innerHTML = `
          <div class="col-12">
            <div class="alert alert-light border text-center py-4">
              <div class="fw-bold mb-1">Tidak ditemukan berita untuk "${escapeAttrAndText(cleaned)}".</div>
              <small class="text-muted d-block mb-3">Coba kata kunci lain atau kembali ke semua berita.</small>
              <button type="button" class="btn btn-sm btn-danger" id="btn-reset-search">Reset Pencarian</button>
            </div>
          </div>`;
        const resetBtn = document.getElementById('btn-reset-search');
        if (resetBtn) resetBtn.addEventListener('click', () => performSearch(''));
      }
      return;
    }

    renderNewsResults(combined);
    renderSidebar(combined);
    renderArchiveTable(combined, currentQuery);
    if (container) {
      container.insertAdjacentHTML('afterbegin', `
        <div class="col-12">
          <div class="alert alert-info py-2 d-flex align-items-center justify-content-between gap-2 mb-1">
            <small>Menampilkan <strong>${combined.length}</strong> berita untuk "<strong>${escapeAttrAndText(cleaned)}</strong>".</small>
            <button type="button" class="btn btn-sm btn-outline-primary py-0" id="btn-reset-search">Reset</button>
          </div>
        </div>`);
      const resetBtn = document.getElementById('btn-reset-search');
      if (resetBtn) resetBtn.addEventListener('click', () => performSearch(''));
    }
    fixMapSize();
  } finally {
    if (spinner && requestId === latestNewsRequestId) spinner.classList.add('d-none');
  }
}

// ── Inisialisasi ──────────────────────────────────────
window.refreshCategoryChart = refreshCategoryChart;
window.refreshPopularSidebar = refreshPopularSidebar;
window.reloadPortalNews = function () {
  if (activeSearchKeyword) {
    performSearch(activeSearchKeyword);
  } else {
    loadNews(currentQuery);
  }
  refreshPopularSidebar();
  refreshCategoryChart();
};

document.addEventListener('DOMContentLoaded', () => {
  // Delegasi klik artikel (slider, grid, sidebar, tabel arsip)
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-article-index]');
    if (!trigger) return;
    if (trigger.tagName === 'A' && trigger.getAttribute('href') && /^https?:\/\//i.test(trigger.getAttribute('href'))) {
      return;
    }
    event.preventDefault();
    const idx = Number(trigger.getAttribute('data-article-index'));
    const sourceList = trigger.getAttribute('data-article-list') || 'active';
    if (Number.isInteger(idx)) handleArticleOpen(idx, sourceList);
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const trigger = event.target.closest('.swiper-slide[data-article-index]');
    if (!trigger) return;
    event.preventDefault();
    const idx = Number(trigger.getAttribute('data-article-index'));
    if (Number.isInteger(idx)) handleArticleOpen(idx);
  });

  // Tombol kategori
  document.querySelectorAll('.btn-kategori').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-kategori').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      resetSearchState();
      loadNews(btn.dataset.q);
    });
  });

  // Tombol Muat Lebih Banyak (Pagination)
  const loadMoreBtn = document.getElementById('btn-load-more');
  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', () => {
      const nextCount = currentGridVisibleCount + TOTAL_GRID;
      const alertBanner = document.querySelector('#news-container > .col-12 > .alert-info');
      const bannerHtml = alertBanner ? alertBanner.parentElement.outerHTML : '';
      renderGrid(activeItems, currentGridStartIdx, nextCount);
      if (bannerHtml) {
        const container = document.getElementById('news-container');
        if (container) container.insertAdjacentHTML('afterbegin', bannerHtml);
        const resetBtn = document.getElementById('btn-reset-search');
        if (resetBtn) resetBtn.addEventListener('click', () => performSearch(''));
      }
    });
  }

  // Pencarian berita
  const searchForm = document.getElementById('news-search-form');
  const searchInput = document.getElementById('news-search-input');
  const searchClear = document.getElementById('news-search-clear');
  if (searchForm && searchInput) {
    searchForm.addEventListener('submit', event => {
      event.preventDefault();
      performSearch(searchInput.value);
    });
    searchInput.addEventListener('input', () => {
      if (searchClear) searchClear.classList.toggle('d-none', !searchInput.value.trim());
    });
  }
  if (searchClear) {
    searchClear.addEventListener('click', () => performSearch(''));
  }

  // Load awal & sinkronisasi grafik
  loadNews(currentQuery);
  refreshCategoryChart();

  // Auto-refresh setiap 5 menit (saat tidak sedang mencari)
  setInterval(() => {
    if (!activeSearchKeyword) {
      loadNews(currentQuery);
      refreshCategoryChart();
    }
  }, 5 * 60 * 1000);
});
