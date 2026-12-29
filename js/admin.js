/* Panel Admin CRUD Berita berbasis Supabase Auth. */
(function () {
  const service = window.RatatoskarNewsService;
  let cachedAdminRows = [];

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showAlert(message, type = 'info') {
    const el = document.getElementById('admin-alert');
    if (!el) return;
    el.className = `alert alert-${type}`;
    el.textContent = message;
    el.classList.remove('d-none');
  }

  function hideAlert() {
    const el = document.getElementById('admin-alert');
    if (!el) return;
    el.classList.add('d-none');
    el.textContent = '';
  }

  function resetForm() {
    const form = document.getElementById('admin-news-form');
    if (form) form.reset();
    const idEl = document.getElementById('admin-news-id');
    const titleEl = document.getElementById('admin-form-title');
    const cancelBtn = document.getElementById('admin-cancel-edit');
    const saveBtn = document.getElementById('admin-save-btn');
    const sourceEl = document.getElementById('admin-news-source');
    const pubDateEl = document.getElementById('admin-news-pubdate');
    if (idEl) idEl.value = '';
    if (titleEl) titleEl.textContent = 'Tambah Berita Baru';
    if (cancelBtn) cancelBtn.classList.add('d-none');
    if (saveBtn) saveBtn.innerHTML = '<i class="fa-solid fa-floppy-disk me-1"></i> Simpan Berita';
    if (sourceEl) sourceEl.value = 'Ratatoskar News';
    if (pubDateEl) pubDateEl.value = new Date().toISOString().slice(0, 10);
  }

  function isValidArticleLink(rawUrl) {
    const value = String(rawUrl || '').trim();
    return value === '' || value === '#' || /^https?:\/\//i.test(value);
  }

  function isValidImageUrl(rawUrl) {
    const value = String(rawUrl || '').trim();
    return value === '' || /^https?:\/\//i.test(value);
  }

  const CATEGORY_LABELS = {
    'berita indonesia terbaru': 'Terkini',
    'berita terkini indonesia': 'Terkini',
    'terkini': 'Terkini',
    'teknologi': 'Teknologi',
    'olahraga indonesia': 'Olahraga',
    'olahraga': 'Olahraga',
    'ekonomi bisnis': 'Ekonomi',
    'ekonomi': 'Ekonomi',
    'hiburan selebriti': 'Hiburan',
    'hiburan': 'Hiburan',
    'politik nasional': 'Politik',
    'politik': 'Politik',
    'sains kesehatan': 'Sains',
    'sains': 'Sains',
    'sosial indonesia': 'Sosial',
    'sosial': 'Sosial',
    'pendidikan kampus': 'Pendidikan',
    'pendidikan': 'Pendidikan',
  };

  function formatCategoryLabel(category) {
    const key = String(category || '').toLowerCase().trim();
    if (!key) return '-';
    if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
    return key.charAt(0).toUpperCase() + key.slice(1);
  }

  function formatDateInput(dateStr) {
    if (!dateStr) return new Date().toISOString().slice(0, 10);
    const d = new Date(dateStr);
    if (isNaN(d)) return '';
    return d.toISOString().slice(0, 10);
  }

  function renderAdminTable(rows) {
    const tbody = document.getElementById('admin-news-tbody');
    if (!tbody) return;
    cachedAdminRows = rows;

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">Belum ada berita di tabel public.news.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(row => `
      <tr>
        <td>
          <div class="fw-semibold text-truncate" style="max-width: 340px;" title="${esc(row.title)}">${esc(row.title)}</div>
          <small class="text-muted">${esc(row.source || 'Ratatoskar News')}</small>
        </td>
        <td><span class="badge bg-light text-dark border">${esc(formatCategoryLabel(row.category))}</span></td>
        <td class="small text-nowrap">${esc(formatDateInput(row.pub_date || row.created_at))}</td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-primary me-1" data-admin-edit="${esc(row.id)}" title="Edit">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-admin-delete="${esc(row.id)}" title="Hapus">
            <i class="fa-solid fa-trash"></i>
          </button>
        </td>
      </tr>`).join('');
  }

  async function refreshAdminTable() {
    const tbody = document.getElementById('admin-news-tbody');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">Memuat daftar berita...</td></tr>';
    }
    const rows = await service.getNewsFromSupabase(window.RatatoskarNewsConfig.defaultQuery);
    renderAdminTable(rows);
  }

  function setAuthUI(session) {
    const authPanel = document.getElementById('admin-auth-panel');
    const crudPanel = document.getElementById('admin-crud-panel');
    const emailEl = document.getElementById('admin-user-email');

    if (session && session.user) {
      if (authPanel) authPanel.classList.add('d-none');
      if (crudPanel) crudPanel.classList.remove('d-none');
      if (emailEl) emailEl.textContent = session.user.email || 'Admin';
      refreshAdminTable();
      resetForm();
    } else {
      if (authPanel) authPanel.classList.remove('d-none');
      if (crudPanel) crudPanel.classList.add('d-none');
      if (emailEl) emailEl.textContent = '-';
    }
  }

  async function syncSession() {
    const client = window.supabaseClient;
    if (!client) {
      showAlert('Koneksi Supabase belum tersedia.', 'danger');
      return;
    }
    const { data, error } = await client.auth.getSession();
    if (error) {
      showAlert('Gagal memeriksa sesi login: ' + error.message, 'danger');
      return;
    }
    setAuthUI(data ? data.session : null);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const modalEl = document.getElementById('adminNewsModal');
    const loginForm = document.getElementById('admin-login-form');
    const logoutBtn = document.getElementById('admin-logout-btn');
    const newsForm = document.getElementById('admin-news-form');
    const cancelEditBtn = document.getElementById('admin-cancel-edit');
    const tbody = document.getElementById('admin-news-tbody');

    if (modalEl) {
      modalEl.addEventListener('show.bs.modal', () => {
        hideAlert();
        syncSession();
      });
    }

    if (loginForm) {
      loginForm.addEventListener('submit', async event => {
        event.preventDefault();
        hideAlert();
        const client = window.supabaseClient;
        if (!client) {
          showAlert('Supabase client tidak tersedia.', 'danger');
          return;
        }
        const email = document.getElementById('admin-email').value.trim();
        const password = document.getElementById('admin-password').value;
        const btn = document.getElementById('admin-login-btn');
        btn.disabled = true;

        try {
          const { data, error } = await client.auth.signInWithPassword({ email, password });
          if (error) {
            showAlert('Login gagal: ' + error.message, 'danger');
            return;
          }
          showAlert('Berhasil masuk sebagai admin.', 'success');
          setAuthUI(data.session);
        } finally {
          btn.disabled = false;
        }
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        const client = window.supabaseClient;
        if (!client) return;
        await client.auth.signOut();
        setAuthUI(null);
        showAlert('Anda telah keluar.', 'info');
      });
    }

    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        resetForm();
        hideAlert();
      });
    }

    if (newsForm) {
      newsForm.addEventListener('submit', async event => {
        event.preventDefault();
        hideAlert();

        const idVal = document.getElementById('admin-news-id').value.trim();
        const pubDateVal = document.getElementById('admin-news-pubdate').value;
        const linkVal = document.getElementById('admin-news-link').value.trim();
        const imageVal = document.getElementById('admin-news-image').value.trim();

        if (!isValidArticleLink(linkVal)) {
          showAlert('URL sumber harus diawali http://, https://, atau diisi #.', 'warning');
          return;
        }
        if (!isValidImageUrl(imageVal)) {
          showAlert('URL gambar harus diawali http:// atau https://.', 'warning');
          return;
        }

        const payload = {
          title: document.getElementById('admin-news-title').value.trim(),
          category: document.getElementById('admin-news-category').value,
          source: document.getElementById('admin-news-source').value.trim() || 'Ratatoskar News',
          link: linkVal || '#',
          image: imageVal,
          description: document.getElementById('admin-news-description').value.trim(),
          pub_date: pubDateVal ? `${pubDateVal}T08:00:00+07:00` : new Date().toISOString(),
        };

        const saveBtn = document.getElementById('admin-save-btn');
        saveBtn.disabled = true;

        try {
          const result = idVal
            ? await service.updateNewsInSupabase(Number(idVal), payload)
            : await service.createNewsInSupabase(payload);

          if (result.error) {
            showAlert(
              'Gagal menyimpan berita: ' + result.error.message +
              ' (Pastikan SQL policy tulis authenticated dari sql/supabase-upgrade.sql sudah dijalankan.)',
              'danger',
            );
            return;
          }

          showAlert(idVal ? 'Berita berhasil diperbarui.' : 'Berita baru berhasil ditambahkan.', 'success');
          resetForm();
          await refreshAdminTable();
          if (typeof window.reloadPortalNews === 'function') window.reloadPortalNews();
        } finally {
          saveBtn.disabled = false;
        }
      });
    }

    if (tbody) {
      tbody.addEventListener('click', async event => {
        const editBtn = event.target.closest('[data-admin-edit]');
        if (editBtn) {
          const targetId = editBtn.getAttribute('data-admin-edit');
          const row = cachedAdminRows.find(item => String(item.id) === String(targetId));
          if (!row) return;

          document.getElementById('admin-news-id').value = row.id;
          document.getElementById('admin-news-title').value = row.title || '';
          document.getElementById('admin-news-category').value = row.category || 'berita indonesia terbaru';
          document.getElementById('admin-news-source').value = row.source || 'Ratatoskar News';
          document.getElementById('admin-news-link').value = row.link || '#';
          document.getElementById('admin-news-image').value = row.image || '';
          document.getElementById('admin-news-description').value = row.description || '';
          document.getElementById('admin-news-pubdate').value = formatDateInput(row.pub_date || row.created_at);
          document.getElementById('admin-form-title').textContent = `Edit Berita #${row.id}`;
          document.getElementById('admin-cancel-edit').classList.remove('d-none');
          document.getElementById('admin-save-btn').innerHTML = '<i class="fa-solid fa-floppy-disk me-1"></i> Perbarui Berita';
          hideAlert();
          return;
        }

        const delBtn = event.target.closest('[data-admin-delete]');
        if (delBtn) {
          const targetId = delBtn.getAttribute('data-admin-delete');
          if (!window.confirm('Yakin ingin menghapus berita ini dari Supabase?')) return;
          hideAlert();
          const { error } = await service.deleteNewsInSupabase(Number(targetId));
          if (error) {
            showAlert('Gagal menghapus berita: ' + error.message, 'danger');
            return;
          }
          showAlert('Berita berhasil dihapus.', 'success');
          await refreshAdminTable();
          if (typeof window.reloadPortalNews === 'function') window.reloadPortalNews();
        }
      });
    }
  });
})();
