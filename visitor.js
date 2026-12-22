// ==========================================
// VISITOR COUNTER BERBASIS LOCALSTORAGE
// Menghitung kunjungan secara otomatis & offline
// ==========================================
function updateVisitorCount() {
  const visitorElement = document.getElementById('visitor-count');
  if (!visitorElement) return;

  // Ambil data kunjungan dari localStorage (default 1250 jika belum ada)
  let visits = localStorage.getItem('uts_visitor_count');
  if (!visits) {
    visits = 1250;
  } else {
    visits = parseInt(visits, 10) + 1;
  }

  // Simpan nilai terbaru ke localStorage
  localStorage.setItem('uts_visitor_count', visits);

  // Tampilkan ke elemen web dengan format angka lokal
  visitorElement.innerText = Number(visits).toLocaleString('id-ID') + " Pengunjung";
}

// Jalankan saat dokumen selesai dimuat
document.addEventListener('DOMContentLoaded', updateVisitorCount);