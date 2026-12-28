/* News API requests, response normalization, and cache management. */
(function () {
  const config = window.RatatoskarNewsConfig;
  const memoryCache = new Map();

  function createFeedItem({ id, title, link, pubDate, source, image, description, category, sourceQuery, views }) {
    const values = {
      title: title || '',
      link: link || '#',
      pubDate: pubDate || '',
      source: source || 'Google News',
      description: description || '',
    };
    return {
      ...values,
      _id: id ?? null,
      _img: image || '',
      _category: category || '',
      _sourceQuery: sourceQuery || '',
      _views: Number.isFinite(Number(views)) ? Number(views) : 0,
      querySelector(selector) {
        return values[selector] !== undefined ? { textContent: values[selector] } : null;
      },
      getElementsByTagNameNS() { return []; },
    };
  }

  async function fetchWithTimeout(url) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.requestTimeout);
    try {
      return await fetch(url, { cache: 'no-store', signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function fetchViaRssFeed(feedUrl) {
    const apiUrl = new URL('https://api.rss2json.com/v1/api.json');
    apiUrl.searchParams.set('rss_url', feedUrl);

    const response = await fetchWithTimeout(apiUrl.toString());
    if (!response.ok) throw new Error('rss2json gagal: ' + response.status);

    const data = await response.json();
    if (data.status !== 'ok' || !data.items || !data.items.length) {
      throw new Error(data.message || 'rss2json tidak mengembalikan artikel');
    }

    return data.items.map(item => createFeedItem({
      title: item.title,
      link: item.link,
      pubDate: item.pubDate,
      source: item.author || (data.feed && data.feed.title),
      image: item.thumbnail || (item.enclosure && item.enclosure.link),
      description: item.description,
    }));
  }

  async function fetchViaRss2Json(query) {
    const rssUrl = new URL('https://news.google.com/rss/search');
    rssUrl.searchParams.set('q', query === config.defaultQuery ? 'Indonesia' : query);
    rssUrl.searchParams.set('hl', 'id');
    rssUrl.searchParams.set('gl', 'ID');
    rssUrl.searchParams.set('ceid', 'ID:id');
    return fetchViaRssFeed(rssUrl.toString());
  }

  async function fetchViaGdelt(query) {
    const normalizedQuery = (query || config.defaultQuery).toLowerCase().trim();
    const apiUrl = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
    apiUrl.searchParams.set(
      'query',
      config.gdeltQueryMap[normalizedQuery] || `${query} sourcelang:indonesian`,
    );
    apiUrl.searchParams.set('mode', 'ArtList');
    apiUrl.searchParams.set('format', 'json');
    apiUrl.searchParams.set('sort', 'DateDesc');
    apiUrl.searchParams.set('maxrecords', '50');

    const response = await fetchWithTimeout(apiUrl.toString());
    if (!response.ok) throw new Error('GDELT gagal: ' + response.status);

    const data = await response.json();
    if (!Array.isArray(data.articles) || !data.articles.length) {
      throw new Error('GDELT tidak menemukan artikel untuk kategori ini');
    }

    return data.articles.map(article => {
      const dateMatch = (article.seendate || '')
        .match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
      const pubDate = dateMatch
        ? `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}T${dateMatch[4]}:${dateMatch[5]}:${dateMatch[6]}Z`
        : article.seendate || '';
      return createFeedItem({
        title: article.title,
        link: article.url,
        pubDate,
        source: article.domain || 'GDELT News',
        image: article.socialimage,
      });
    });
  }

  function saveNewsCache(query, items) {
    try {
      const articles = items.map(item => ({
        title: item.title || '',
        link: item.link || '#',
        pubDate: item.pubDate || '',
        source: item.source || 'Google News',
        description: item.description || '',
        image: item._img || '',
      }));
      localStorage.setItem(config.cachePrefix + query, JSON.stringify(articles));
    } catch (error) {
      console.warn('[Ratatoskar News] Berita tidak dapat disimpan untuk cache.', error);
    }
  }

  function readNewsCache(query) {
    try {
      const cached = localStorage.getItem(config.cachePrefix + query);
      if (!cached) return [];
      const articles = JSON.parse(cached);
      if (!Array.isArray(articles)) throw new Error('Format cache berita tidak valid');
      return articles.map(article => createFeedItem(article));
    } catch (error) {
      console.warn('[Ratatoskar News] Cache berita tidak dapat dibaca.', error);
      return [];
    }
  }

  function getNewsQueryCandidates(query) {
    const base = (query || config.defaultQuery).toLowerCase().trim();
    const variants = config.categorySearchVariants[base];
    const primaryQuery = config.categoryQueryMap[base] || base;
    if (base === 'pendidikan kampus' ||
        base === 'politik nasional' ||
        base === 'sosial indonesia') {
      return variants || [primaryQuery];
    }
    return base === config.defaultQuery
      ? [config.defaultQuery]
      : [...new Set([...(variants || [primaryQuery]), config.defaultQuery])];
  }

  function getCategoryRelevantItems(items, query) {
    const keywords = config.categoryCacheKeywords[(query || '').toLowerCase().trim()];
    if (!keywords) return [];
    return items.filter(item => {
      const title = (item.title || '').toLowerCase();
      const description = (item.description || '').toLowerCase();
      return keywords.some(keyword =>
        title.includes(keyword) || description.includes(keyword));
    });
  }

  function getRecentItems(items, maxAge) {
    const cutoff = Date.now() - maxAge;
    return items
      .map(item => ({ item, publishedAt: Date.parse(item.pubDate || '') }))
      .filter(entry => Number.isFinite(entry.publishedAt) &&
        entry.publishedAt >= cutoff &&
        entry.publishedAt <= Date.now())
      .sort((first, second) => second.publishedAt - first.publishedAt)
      .map(entry => entry.item);
  }

  async function getNewsFromSupabase(query) {
    const client = window.supabaseClient;
    if (!client) return [];

    const normalizedQuery = (query || config.defaultQuery).toLowerCase().trim();
    let request = client
      .from('news')
      .select('*')
      .order('created_at', { ascending: false });

    if (normalizedQuery && normalizedQuery !== config.defaultQuery) {
      request = request.eq('category', normalizedQuery);
    }

    const { data, error } = await request;
    if (error) {
      console.error('Gagal mengambil berita:', error);
      return [];
    }

    return Array.isArray(data) ? data : [];
  }

  function mapSupabaseRowsToFeedItems(rows) {
    return rows.map(row => createFeedItem({
      id: row.id,
      title: row.title,
      link: row.link,
      pubDate: row.pub_date || row.created_at,
      source: row.source || 'Ratatoskar News',
      image: row.image,
      description: row.description,
      category: row.category || '',
      sourceQuery: 'supabase',
      views: row.views,
    }));
  }

  async function incrementNewsView(articleId) {
    const client = window.supabaseClient;
    if (!client || articleId === null || articleId === undefined || typeof client.rpc !== 'function') {
      return { views: null, error: null };
    }
    const { data, error } = await client.rpc('increment_news_views', {
      article_id: Number(articleId),
    });
    if (error) {
      console.warn('[Ratatoskar News] Gagal menambah views artikel:', error.message);
      return { views: null, error };
    }
    clearNewsCache();
    return { views: data !== null && data !== undefined ? Number(data) : null, error: null };
  }

  async function getPopularNewsFromSupabase(limit = 5) {
    const client = window.supabaseClient;
    if (!client) return [];

    let { data, error } = await client
      .from('news')
      .select('*')
      .order('views', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    // Fallback jika kolom views belum ditambahkan di Supabase
    if (error) {
      const fallback = await client
        .from('news')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (fallback.error) return [];
      data = fallback.data;
    }

    return Array.isArray(data) ? mapSupabaseRowsToFeedItems(data) : [];
  }

  function clearNewsCache() {
    memoryCache.clear();
  }

  async function searchNewsInSupabase(keyword) {
    const client = window.supabaseClient;
    const cleaned = String(keyword || '').replace(/[%(),.*]/g, ' ').trim();
    if (!client || !cleaned) return [];

    const pattern = `%${cleaned}%`;
    const { data, error } = await client
      .from('news')
      .select('*')
      .or(`title.ilike.${pattern},description.ilike.${pattern},source.ilike.${pattern},category.ilike.${pattern}`)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Gagal mencari berita di Supabase:', error);
      return [];
    }

    return Array.isArray(data) ? mapSupabaseRowsToFeedItems(data) : [];
  }

  async function getCategoryCountsFromSupabase() {
    const client = window.supabaseClient;
    if (!client) return null;

    let hasViewsColumn = true;
    let { data, error } = await client
      .from('news')
      .select('category, views');

    if (error) {
      hasViewsColumn = false;
      const fallback = await client
        .from('news')
        .select('category');
      if (fallback.error) return null;
      data = fallback.data;
    }

    if (!Array.isArray(data) || !data.length) {
      return null;
    }

    const counts = {};
    const viewsByCategory = {};
    let totalViews = 0;
    data.forEach(row => {
      const key = String(row.category || config.defaultQuery).toLowerCase().trim();
      counts[key] = (counts[key] || 0) + 1;
      const v = hasViewsColumn ? (Number(row.views) || 0) : 0;
      viewsByCategory[key] = (viewsByCategory[key] || 0) + v;
      totalViews += v;
    });
    return { counts, viewsByCategory, totalViews, hasViewsColumn };
  }

  async function createNewsInSupabase(payload) {
    const client = window.supabaseClient;
    if (!client) return { data: null, error: { message: 'Supabase client tidak tersedia.' } };
    const result = await client.from('news').insert([payload]).select().single();
    if (!result.error) clearNewsCache();
    return result;
  }

  async function updateNewsInSupabase(id, payload) {
    const client = window.supabaseClient;
    if (!client) return { data: null, error: { message: 'Supabase client tidak tersedia.' } };
    const result = await client.from('news').update(payload).eq('id', id).select().single();
    if (!result.error) clearNewsCache();
    return result;
  }

  async function deleteNewsInSupabase(id) {
    const client = window.supabaseClient;
    if (!client) return { error: { message: 'Supabase client tidak tersedia.' } };
    const result = await client.from('news').delete().eq('id', id);
    if (!result.error) clearNewsCache();
    return result;
  }

  async function fetchNews(query) {
    const cachedResult = memoryCache.get(query);
    const categoryFeeds = config.categoryRssFeeds[(query || '').toLowerCase().trim()] || [];
    const isSocialCategory = (query || '').toLowerCase().trim() === 'sosial indonesia';
    const cachedSpecificFeed = cachedResult &&
      (cachedResult.result.sourceQuery === 'supabase' ||
        categoryFeeds.includes(cachedResult.result.sourceQuery));
    if (cachedResult &&
        (cachedSpecificFeed || (!categoryFeeds.length && !cachedResult.result.usedGeneralFeed)) &&
        Date.now() - cachedResult.fetchedAt < config.memoryCacheTtl) {
      const items = isSocialCategory
        ? getRecentItems(cachedResult.result.items, config.socialNewsMaxAge)
        : cachedResult.result.items;
      if (items.length) return { ...cachedResult.result, items };
    }

    const supabaseRows = await getNewsFromSupabase(query);
    if (supabaseRows.length) {
      let items = mapSupabaseRowsToFeedItems(supabaseRows);
      if (isSocialCategory) {
        items = getRecentItems(items, config.socialNewsMaxAge);
      }
      if (items.length) {
        saveNewsCache(query, items);
        const result = { items, usedGeneralFeed: false, sourceQuery: 'supabase' };
        memoryCache.set(query, { result, fetchedAt: Date.now() });
        return result;
      }
    }

    let lastError = null;
    for (const feedUrl of categoryFeeds) {
      try {
        let items = await fetchViaRssFeed(feedUrl);
        if (isSocialCategory) {
          items = getRecentItems(items, config.socialNewsMaxAge);
          if (!items.length) {
            lastError = new Error('Feed sosial tidak memiliki berita dalam tujuh hari terakhir.');
            continue;
          }
        }
        saveNewsCache(query, items);
        const result = { items, usedGeneralFeed: false, sourceQuery: feedUrl };
        memoryCache.set(query, { result, fetchedAt: Date.now() });
        return result;
      } catch (error) {
        lastError = error;
        console.warn('[Ratatoskar News] Feed kategori gagal:', feedUrl, error.message);
      }
    }

    const candidates = getNewsQueryCandidates(query);
    for (let index = 0; index < candidates.length; index++) {
      const candidate = candidates[index];
      let items;
      try {
        items = await fetchViaRss2Json(candidate);
      } catch (error) {
        lastError = error;
        console.warn('[Ratatoskar News] rss2json gagal untuk kategori:', candidate, error.message);
        try {
          items = await fetchViaGdelt(candidate);
        } catch (fallbackError) {
          lastError = fallbackError;
          console.warn('[Ratatoskar News] GDELT juga gagal untuk kategori:', candidate, fallbackError.message);
          continue;
        }
      }

      if (isSocialCategory) {
        items = getRecentItems(items, config.socialNewsMaxAge);
        items = getCategoryRelevantItems(items, query);
        if (!items.length) {
          try {
            items = getCategoryRelevantItems(
              getRecentItems(await fetchViaGdelt(candidate), config.socialNewsMaxAge),
              query,
            );
          } catch (error) {
            lastError = error;
            console.warn('[Ratatoskar News] GDELT tidak menemukan berita sosial terbaru:', error.message);
          }
          if (!items.length) {
            lastError = lastError || new Error('Tidak ada berita sosial yang relevan dalam tujuh hari terakhir.');
            continue;
          }
        }
      }

      const isGeneralQuery = candidate.toLowerCase().trim() === config.defaultQuery;
      saveNewsCache(isGeneralQuery ? config.defaultQuery : query, items);
      const result = {
        items,
        usedGeneralFeed: isGeneralQuery,
        sourceQuery: candidate,
      };
      memoryCache.set(query, { result, fetchedAt: Date.now() });
      return result;
    }

    throw lastError || new Error('Semua sumber berita gagal diakses.');
  }

  window.getNewsFromSupabase = getNewsFromSupabase;

  window.RatatoskarNewsService = {
    fetchNews,
    getNewsFromSupabase,
    getPopularNewsFromSupabase,
    incrementNewsView,
    searchNewsInSupabase,
    getCategoryCountsFromSupabase,
    createNewsInSupabase,
    updateNewsInSupabase,
    deleteNewsInSupabase,
    clearNewsCache,
    readNewsCache,
    getCategoryRelevantItems,
    getRecentItems,
  };
})();
