// ==========================================
// VISITOR COUNTER BERBASIS SUPABASE
// Prioritas: RPC atomic increment_visitor()
// Fallback: SELECT + UPDATE -> localStorage
// ==========================================
function renderVisitorCount(visitorElement, total) {
  visitorElement.textContent = Number(total).toLocaleString('id-ID') + ' Pengunjung';
}

function updateLocalVisitorCount(visitorElement) {
  let visits = localStorage.getItem('uts_visitor_count');
  visits = visits ? parseInt(visits, 10) + 1 : 1250;
  localStorage.setItem('uts_visitor_count', visits);
  renderVisitorCount(visitorElement, visits);
}

async function updateAndShowVisitorCount() {
  const visitorElement = document.getElementById('visitor-count');
  if (!visitorElement) return;

  const client = window.supabaseClient;
  if (!client) {
    updateLocalVisitorCount(visitorElement);
    return;
  }

  try {
    // 1. Coba fungsi RPC atomic increment_visitor() (aman dari race condition & manipulasi)
    if (typeof client.rpc === 'function') {
      const { data: rpcTotal, error: rpcError } = await client.rpc('increment_visitor');
      if (!rpcError && rpcTotal !== null && rpcTotal !== undefined && Number.isFinite(Number(rpcTotal))) {
        const finalTotal = Number(rpcTotal);
        localStorage.setItem('uts_visitor_count', finalTotal);
        renderVisitorCount(visitorElement, finalTotal);
        return;
      }
    }

    // 2. Fallback: SELECT + UPDATE tabel visitors (id = 1) jika RPC belum dibuat
    const { data, error } = await client
      .from('visitors')
      .select('total')
      .eq('id', 1)
      .single();

    if (error || !data) {
      console.error('Gagal mengambil data visitor dari Supabase:', error);
      updateLocalVisitorCount(visitorElement);
      return;
    }

    const currentTotal = Number(data.total) || 0;
    const newTotal = currentTotal + 1;

    const { data: updated, error: updateError } = await client
      .from('visitors')
      .update({ total: newTotal })
      .eq('id', 1)
      .select('total')
      .single();

    if (updateError || !updated) {
      console.error('Gagal memperbarui data visitor di Supabase:', updateError);
      renderVisitorCount(visitorElement, currentTotal);
      return;
    }

    const finalTotal = Number(updated.total);
    localStorage.setItem('uts_visitor_count', finalTotal);
    renderVisitorCount(visitorElement, finalTotal);
  } catch (err) {
    console.error('Kesalahan saat mengakses visitor counter Supabase:', err);
    updateLocalVisitorCount(visitorElement);
  }
}

window.updateAndShowVisitorCount = updateAndShowVisitorCount;
document.addEventListener('DOMContentLoaded', updateAndShowVisitorCount);