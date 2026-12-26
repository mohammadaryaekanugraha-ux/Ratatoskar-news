window.RatatoskarNewsConfig = {
  totalSlides: 5,
  totalGrid: 6,
  totalSidebar: 5,
  defaultQuery: 'berita indonesia terbaru',
  cachePrefix: 'ratatoskar-news-',
  requestTimeout: 10000,
  memoryCacheTtl: 3 * 60 * 1000,
  socialNewsMaxAge: 7 * 24 * 60 * 60 * 1000,
  fallbackImages: [
    'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&q=80',
    'https://images.unsplash.com/photo-1495020689067-958852a7765e?w=800&q=80',
    'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800&q=80',
    'https://images.unsplash.com/photo-1611532736597-de2d4265fba3?w=800&q=80',
    'https://images.unsplash.com/photo-1560472355-536de3962603?w=800&q=80',
    'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=800&q=80',
    'https://images.unsplash.com/photo-1532094349884-543559563c5b?w=800&q=80',
    'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&q=80',
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800&q=80',
    'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&q=80',
    'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?w=800&q=80',
    'https://images.unsplash.com/photo-1588776814546-1ffebb5e9945?w=800&q=80',
  ],
  categoryImageMap: {
    'berita indonesia terbaru': [0, 1, 3, 4, 8, 10],
    'teknologi': [2, 3, 6, 7, 2, 3],
    'olahraga indonesia': [5, 5, 9, 5, 5, 9],
    'ekonomi bisnis': [4, 8, 4, 8, 1, 4],
    'hiburan selebriti': [9, 3, 0, 9, 3, 0],
    'politik nasional': [10, 0, 8, 10, 1, 4],
    'sains kesehatan': [6, 11, 6, 7, 11, 6],
    'pendidikan kampus': [7, 7, 2, 7, 7, 2],
    'sosial indonesia': [0, 1, 3, 10, 8, 9],
  },
  categoryQueryMap: {
    'berita indonesia terbaru': 'berita indonesia terbaru',
    'teknologi': 'teknologi Indonesia',
    'olahraga indonesia': 'olahraga Indonesia',
    'ekonomi bisnis': 'ekonomi Indonesia',
    'hiburan selebriti': 'hiburan Indonesia',
    'politik nasional': 'politik Indonesia',
    'sains kesehatan': 'sains Indonesia',
    'pendidikan kampus': 'pendidikan Indonesia',
    'sosial indonesia': 'sosial Indonesia',
  },
  categorySearchVariants: {
    'ekonomi bisnis': ['ekonomi Indonesia', 'bisnis Indonesia', 'keuangan Indonesia', 'pasar saham Indonesia'],
    'pendidikan kampus': ['pendidikan Indonesia'],
    'politik nasional': ['politik Indonesia', 'pemerintah Indonesia politik', 'DPR Indonesia'],
    'sosial indonesia': ['sosial Indonesia', 'isu sosial Indonesia', 'masyarakat Indonesia'],
  },
  categoryCacheKeywords: {
    'ekonomi bisnis': [
      'ekonomi', 'bisnis', 'keuangan', 'rupiah', 'saham', 'pasar', 'inflasi',
      'investasi', 'perbankan', 'harga', 'ekspor', 'impor', 'pangan',
    ],
    'pendidikan kampus': [
      'pendidikan', 'sekolah', 'kampus', 'siswa', 'mahasiswa', 'guru',
      'beasiswa', 'universitas', 'akademik', 'belajar', 'kurikulum',
    ],
    'politik nasional': [
      'politik', 'presiden', 'pemerintah', 'menteri', 'dpr', 'mpr', 'partai',
      'pemilu', 'pilkada', 'parlemen', 'kebijakan', 'negara', 'prabowo',
    ],
    'sosial indonesia': [
      'sosial', 'masyarakat', 'warga', 'komunitas', 'bansos', 'bantuan sosial',
      'kemiskinan', 'kesejahteraan', 'disabilitas', 'buruh', 'migran',
      'perempuan', 'anak', 'perlindungan', 'bencana', 'relawan',
      'layanan publik', 'kesehatan masyarakat',
    ],
  },
  gdeltQueryMap: {
    'berita indonesia terbaru': 'Indonesia sourcelang:indonesian',
    'teknologi indonesia': 'technology sourcelang:indonesian',
    'olahraga indonesia': 'sports sourcelang:indonesian',
    'ekonomi indonesia': 'economy sourcelang:indonesian',
    'hiburan indonesia': 'entertainment sourcelang:indonesian',
    'politik indonesia': 'politics sourcelang:indonesian',
    'sains indonesia': 'science sourcelang:indonesian',
    'sosial indonesia': 'society sourcelang:indonesian',
    'isu sosial indonesia': 'society sourcelang:indonesian',
    'masyarakat indonesia': 'society sourcelang:indonesian',
    'pendidikan indonesia': 'education sourcelang:indonesian',
  },
  categoryRssFeeds: {
    'politik nasional': [
      'https://www.antaranews.com/rss/politik.xml',
      'https://www.cnnindonesia.com/nasional/rss',
    ],
    'pendidikan kampus': ['https://www.cnnindonesia.com/edukasi/rss'],
    'ekonomi bisnis': [
      'https://www.cnnindonesia.com/ekonomi/rss',
      'https://finance.detik.com/rss',
      'https://www.antaranews.com/rss/ekonomi.xml',
    ],
    'olahraga indonesia': [
      'https://www.cnnindonesia.com/olahraga/rss',
      'https://www.antaranews.com/rss/olahraga.xml',
    ],
    'sosial indonesia': [
      'https://www.antaranews.com/rss/humaniora.xml',
    ],
  },
};

const SUPABASE_URL = "https://tuxjkfiflexnqbmlfcva.supabase.co";
const SUPABASE_Publishable_KEY = "sb_publishable_OwT4aBefcvR_qxvYoj1ftQ_LaydTgPZ";

const supabaseClient = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_Publishable_KEY)
  : null;
window.supabaseClient = supabaseClient;