// ===== RumahKeep App JS =====
const API = '/api';
let allItems = [];
let editingId = null;
let currentPage = 'dashboard';
let activeStatusFilter = null; // 'all' | 'overdue' | 'today' | 'soon' | null

const CATEGORIES_COLOR = {
  'Kendaraan': '#4A7C59',
  'Obat-obatan': '#B83232',
  'Makanan': '#C49A2A',
  'Perawatan Rumah': '#4A6B8C',
  'Elektronik': '#6B4A8C',
  'Keuangan': '#C4502A',
};

function getCategoryColor(cat) {
  return CATEGORIES_COLOR[cat] || '#6B6256';
}

// ===== DATE HELPERS =====
function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getToday() {
  const now = new Date();
  return now.toISOString().split('T')[0];
}

function daysDiff(targetDateStr) {
  if (!targetDateStr) return null;
  const today = new Date(getToday());
  const target = new Date(targetDateStr);
  return Math.floor((target - today) / 86400000);
}

function getDueDate(item) {
  if (item.item_type === 'periodic') return item.next_due_date;
  return item.expiry_date;
}

// ===== STATUS HELPERS =====
function getItemStatus(item) {
  const dueDate = getDueDate(item);
  if (!dueDate) return { status: 'unknown', days: null };
  const days = daysDiff(dueDate);
  if (days < 0) return { status: 'overdue', days };
  if (days === 0) return { status: 'due-today', days };

  // Check against reminder window
  const reminderWindow = item.item_type === 'periodic'
    ? (item.reminder_days_before ?? 3)
    : (item.alert_days_before ?? 7);

  if (days <= reminderWindow) return { status: 'due-soon', days };
  return { status: 'ok', days };
}

function statusLabel(status, days, type) {
  switch (status) {
    case 'overdue':
      return type === 'expiry'
        ? `Expired ${Math.abs(days)} hari lalu`
        : `Terlambat ${Math.abs(days)} hari`;
    case 'due-today':
      return type === 'expiry' ? 'Expired hari ini!' : 'Jadwal hari ini!';
    case 'due-soon':
      return type === 'expiry' ? `Expired dalam ${days} hari` : `Jadwal dalam ${days} hari`;
    case 'ok':
      return `${days} hari lagi`;
    default:
      return '—';
  }
}

function statusClass(status) {
  return {
    overdue: 'countdown-overdue',
    'due-today': 'countdown-today',
    'due-soon': 'countdown-soon',
    ok: 'countdown-ok',
  }[status] || '';
}

function cardBorderClass(status) {
  return {
    overdue: 'status-overdue',
    'due-today': 'status-due-today',
    'due-soon': 'status-due-soon',
    ok: 'status-ok',
  }[status] || '';
}

function priorityDot(priority) {
  if (!priority) return '';
  const cls = { high: 'priority-high', medium: 'priority-medium', low: 'priority-low' }[priority] || '';
  return `<span class="priority-dot ${cls}"></span>`;
}

function priorityLabel(p) {
  return { high: 'Tinggi', medium: 'Sedang', low: 'Rendah' }[p] || p;
}

function intervalLabel(item) {
  if (!item.interval_value || !item.interval_unit) return '—';
  const unitMap = { days: 'hari', weeks: 'minggu', months: 'bulan', years: 'tahun' };
  return `Setiap ${item.interval_value} ${unitMap[item.interval_unit] || item.interval_unit}`;
}

// ===== API CALLS =====
async function fetchItems() {
  const res = await fetch(`${API}/items`);
  allItems = await res.json();
}

async function fetchStats() {
  const res = await fetch(`${API}/stats`);
  return res.json();
}

async function fetchNotifications() {
  const res = await fetch(`${API}/notifications`);
  return res.json();
}

// ===== TOAST =====
let toastTimeout;
function showToast(msg, type = 'success') {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.className = `toast ${type}`;
  void toast.offsetWidth;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 3000);
}

// ===== NAVIGATION =====
function navigate(page) {
  currentPage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  document.getElementById(`page-${page}`).classList.add('active');
  document.querySelector(`[data-page="${page}"]`)?.classList.add('active');

  const titles = { dashboard: 'Dashboard', items: 'Semua Item', notifications: 'Notifikasi' };
  document.getElementById('page-title').textContent = titles[page] || page;

  if (page === 'dashboard') loadDashboard();
  if (page === 'items') {
    if (allItems.length === 0) fetchItems().then(renderItemsList);
    else renderItemsList();
  }
  if (page === 'notifications') loadNotifications();

  // Close sidebar on mobile
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar').classList.remove('open');
  }
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ===== DASHBOARD =====
async function loadDashboard() {
  await fetchItems();

  // Stats
  try {
    const stats = await fetchStats();
    document.getElementById('stat-total').textContent = stats.total_items ?? 0;
    document.getElementById('stat-overdue').textContent = stats.overdue_count ?? 0;
    document.getElementById('stat-today').textContent = stats.due_today_count ?? 0;
    document.getElementById('stat-soon').textContent = stats.due_soon_count ?? 0;
  } catch (e) { console.error(e); }

  // Notifications badge
  try {
    const notifs = await fetchNotifications();
    const badge = document.getElementById('notif-badge');
    if (notifs.length > 0) {
      badge.textContent = notifs.length;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    // Urgent items (overdue + due today)
    const urgent = notifs.filter(n =>
      n.alert_type === 'expired' || n.alert_type === 'overdue' || n.alert_type === 'due_today' || n.alert_type === 'expires_today'
    );
    const urgentContainer = document.getElementById('urgent-list');
    if (urgent.length === 0) {
      urgentContainer.innerHTML = `<div class="empty-state"><div class="empty-icon">✓</div><div class="empty-title">Tidak ada item yang mendesak</div><p>Semua jadwal terpantau dengan baik.</p></div>`;
    } else {
      urgentContainer.innerHTML = urgent.map(n => renderNotifCard(n)).join('');
    }
  } catch (e) { console.error(e); }

  // All active items
  const activeItems = allItems.filter(i => i.status === 'active');
  const container = document.getElementById('dashboard-items');
  if (activeItems.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">◫</div><div class="empty-title">Belum ada item</div><p>Klik tombol "Tambah" untuk mulai menambahkan item.</p></div>`;
  } else {
    container.innerHTML = activeItems.map(renderItemCard).join('');
  }

  // Category list in sidebar
  buildCategoryList();
}

function renderNotifCard(n) {
  const iconMap = {
    expired: '⚠️', overdue: '⚠️', expires_today: '❗', due_today: '❗',
    expiring_soon: '⏱', due_soon: '🔔',
  };
  const badgeClass = {
    expired: 'badge-expired', overdue: 'badge-overdue',
    expires_today: 'badge-today', due_today: 'badge-today',
    expiring_soon: 'badge-soon', due_soon: 'badge-soon',
  }[n.alert_type] || 'badge-soon';

  const daysText = n.days_remaining < 0
    ? `${Math.abs(n.days_remaining)} hari yang lalu`
    : n.days_remaining === 0 ? 'Hari ini'
    : `${n.days_remaining} hari lagi`;

  return `<div class="notif-item notif-${n.alert_type.replace('_', '-')}" onclick="showDetail('${n.id}')">
    <div class="notif-icon">${iconMap[n.alert_type] || '🔔'}</div>
    <div class="notif-info">
      <div class="notif-name">${n.name}</div>
      <div class="notif-sub">${n.category}${n.storage_location ? ' · ' + n.storage_location : ''}</div>
    </div>
    <div class="notif-badge ${badgeClass}">${daysText}</div>
  </div>`;
}

function renderItemCard(item) {
  const { status, days } = getItemStatus(item);
  const dueDate = getDueDate(item);
  const label = statusLabel(status, days, item.item_type);

  const dateLabel = item.item_type === 'periodic' ? 'Jadwal berikutnya' : 'Expired';
  const typeLabel = item.item_type === 'periodic' ? 'Berkala' : 'Expired';
  const typeBadgeClass = item.item_type === 'periodic' ? 'badge-periodic' : 'badge-expiry';

  const extraAction = item.item_type === 'periodic'
    ? `<button class="btn-action btn-complete" onclick="markComplete(event,'${item.id}')">✓ Tandai Selesai</button>`
    : '';

  return `<div class="item-card ${cardBorderClass(status)}" onclick="showDetail('${item.id}')">
    <div class="item-card-header">
      <div class="item-name">${item.name}</div>
      <span class="item-type-badge ${typeBadgeClass}">${typeLabel}</span>
    </div>
    <div class="item-meta">
      <span class="item-meta-tag">${item.category}</span>
      ${item.priority ? `<span class="item-meta-tag">${priorityDot(item.priority)}${priorityLabel(item.priority)}</span>` : ''}
      ${item.storage_location ? `<span class="item-meta-tag">📍 ${item.storage_location}</span>` : ''}
    </div>
    <div class="item-date">
      <span class="item-date-label">${dateLabel}:</span>
      <span class="item-date-value">${formatDateShort(dueDate)}</span>
    </div>
    ${dueDate ? `<div class="item-countdown ${statusClass(status)}">${label}</div>` : ''}
    <div class="item-card-actions" onclick="event.stopPropagation()">
      ${extraAction}
      <button class="btn-action btn-edit" onclick="openEdit('${item.id}')">✎ Edit</button>
      <button class="btn-action btn-delete" onclick="deleteItem('${item.id}')">✕</button>
    </div>
  </div>`;
}

// ===== ITEMS PAGE =====
const STATUS_FILTER_LABELS = {
  all: 'Semua Item',
  overdue: 'Lewat Jadwal / Expired',
  today: 'Jadwal Hari Ini',
  soon: '7 Hari ke Depan',
};

function renderItemsList() {
  const search = document.getElementById('search-input')?.value?.toLowerCase() || '';
  const filterType = document.getElementById('filter-type')?.value || '';
  const filterCat = document.getElementById('filter-category')?.value || '';
  const filterPrio = document.getElementById('filter-priority')?.value || '';
  const today = getToday();

  let items = allItems.filter(i => i.status !== 'discarded');

  // Filter berdasarkan stat card yang diklik
  if (activeStatusFilter && activeStatusFilter !== 'all') {
    items = items.filter(i => {
      const dueDate = getDueDate(i);
      if (!dueDate) return false;
      const days = daysDiff(dueDate);
      const reminderWindow = i.item_type === 'periodic'
        ? (i.reminder_days_before ?? 3)
        : (i.alert_days_before ?? 7);
      if (activeStatusFilter === 'overdue') return days < 0;
      if (activeStatusFilter === 'today') return days === 0;
      if (activeStatusFilter === 'soon') return days > 0 && days <= 7;
      return true;
    });
  }

  if (search) items = items.filter(i => i.name.toLowerCase().includes(search) || i.category.toLowerCase().includes(search));
  if (filterType) items = items.filter(i => i.item_type === filterType);
  if (filterCat) items = items.filter(i => i.category === filterCat);
  if (filterPrio) items = items.filter(i => i.priority === filterPrio);

  // Tampilkan banner filter aktif
  const bannerContainer = document.getElementById('filter-banner');
  if (activeStatusFilter && activeStatusFilter !== 'all') {
    bannerContainer.innerHTML = `
      <div class="filter-active-banner">
        <span>Menampilkan: <strong>${STATUS_FILTER_LABELS[activeStatusFilter]}</strong> (${items.length} item)</span>
        <button onclick="clearStatusFilter()">&#x2715; Hapus Filter</button>
      </div>`;
  } else {
    bannerContainer.innerHTML = '';
  }

  const container = document.getElementById('items-list');
  if (items.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">&#9647;</div><div class="empty-title">Tidak ada item ditemukan</div></div>`;
  } else {
    container.innerHTML = items.map(renderItemCard).join('');
  }

  // Populate category filter
  const cats = [...new Set(allItems.map(i => i.category))].sort();
  const sel = document.getElementById('filter-category');
  const currentVal = sel.value;
  sel.innerHTML = `<option value="">Semua Kategori</option>` +
    cats.map(c => `<option value="${c}" ${c === currentVal ? 'selected' : ''}>${c}</option>`).join('');
}

function clearStatusFilter() {
  activeStatusFilter = null;
  renderItemsList();
}

async function filterItems() {
  if (allItems.length === 0) await fetchItems();
  renderItemsList();
}

// ===== NOTIFICATIONS PAGE =====
async function loadNotifications() {
  const container = document.getElementById('notif-list');
  container.innerHTML = '<div class="loading">Memuat...</div>';

  try {
    const notifs = await fetchNotifications();

    if (notifs.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon">🎉</div><div class="empty-title">Tidak ada notifikasi aktif</div><p>Semua item terpantau dengan baik!</p></div>`;
      return;
    }

    // Group by urgency
    const groups = {
      critical: { label: '🚨 Kritis — Sudah Lewat / Expired', items: [] },
      today: { label: '❗ Hari Ini', items: [] },
      soon: { label: '⏰ Segera (dalam waktu dekat)', items: [] },
    };

    notifs.forEach(n => {
      if (n.alert_type === 'expired' || n.alert_type === 'overdue') groups.critical.items.push(n);
      else if (n.alert_type === 'expires_today' || n.alert_type === 'due_today') groups.today.items.push(n);
      else groups.soon.items.push(n);
    });

    let html = '';
    for (const [key, group] of Object.entries(groups)) {
      if (group.items.length === 0) continue;
      html += `<div class="notif-group">
        <div class="notif-group-title">${group.label} (${group.items.length})</div>
        ${group.items.map(n => renderNotifCard(n)).join('')}
      </div>`;
    }

    container.innerHTML = html;
  } catch (e) {
    container.innerHTML = `<div class="empty-state">Gagal memuat notifikasi.</div>`;
  }
}

// ===== CATEGORY SIDEBAR =====
function buildCategoryList() {
  const cats = [...new Set(allItems.map(i => i.category))].sort();
  const container = document.getElementById('category-list');
  container.innerHTML = cats.map(cat => {
    const count = allItems.filter(i => i.category === cat && i.status === 'active').length;
    const color = getCategoryColor(cat);
    return `<div class="category-nav-item" onclick="filterByCategory('${cat}')">
      <span style="width:8px;height:8px;border-radius:50%;background:${color};flex-shrink:0;display:inline-block"></span>
      ${cat}
      <span style="margin-left:auto;font-size:11px;opacity:0.6">${count}</span>
    </div>`;
  }).join('');
}

function filterByCategory(cat) {
  activeStatusFilter = null;
  navigate('items');
  setTimeout(() => {
    document.getElementById('filter-category').value = cat;
    renderItemsList();
  }, 50);
}

function filterByStatus(status) {
  activeStatusFilter = status;
  navigate('items');
}

// ===== DETAIL MODAL =====
async function showDetail(id) {
  const item = allItems.find(i => i.id === id);
  if (!item) return;

  const { status, days } = getItemStatus(item);
  const dueDate = getDueDate(item);

  let countdownHtml = '';
  if (dueDate && days !== null) {
    const bgClass = { overdue: '#fee', 'due-today': '#fde8de', 'due-soon': '#fef3cc', ok: '#e8f3ec' }[status] || '#f5f0e8';
    const label = statusLabel(status, days, item.item_type);
    const num = Math.abs(days);
    countdownHtml = `<div class="detail-countdown" style="background:${bgClass}">
      <div class="big-num">${num}</div>
      <div class="big-label">${label}</div>
    </div>`;
  }

  const extraInfo = item.item_type === 'periodic' ? `
    <div class="detail-item">
      <div class="detail-label">Interval</div>
      <div class="detail-value">${intervalLabel(item)}</div>
    </div>
    <div class="detail-item">
      <div class="detail-label">Tanggal Mulai</div>
      <div class="detail-value">${formatDate(item.start_date)}</div>
    </div>
    <div class="detail-item">
      <div class="detail-label">Terakhir Selesai</div>
      <div class="detail-value">${formatDate(item.last_done_date)}</div>
    </div>
    <div class="detail-item">
      <div class="detail-label">Ingatkan H-</div>
      <div class="detail-value">${item.reminder_days_before ?? 3} hari</div>
    </div>
  ` : `
    <div class="detail-item">
      <div class="detail-label">Tanggal Pembelian</div>
      <div class="detail-value">${formatDate(item.purchase_date)}</div>
    </div>
    <div class="detail-item">
      <div class="detail-label">Tanggal Expired</div>
      <div class="detail-value">${formatDate(item.expiry_date)}</div>
    </div>
    <div class="detail-item">
      <div class="detail-label">Alert H-</div>
      <div class="detail-value">${item.alert_days_before ?? 7} hari</div>
    </div>
  `;

  const completeBtn = item.item_type === 'periodic'
    ? `<button class="btn-action btn-complete" onclick="markComplete(event,'${item.id}');closeDetail()">✓ Tandai Selesai</button>`
    : '';

  const imageHtml = item.image_url
    ? `<img src="${item.image_url}" alt="foto" style="width:100%;border-radius:8px;margin-bottom:16px;max-height:180px;object-fit:cover">`
    : '';

  document.getElementById('detail-title').textContent = item.name;
  document.getElementById('detail-body').innerHTML = `
    ${imageHtml}
    ${countdownHtml}
    <div class="detail-grid">
      <div class="detail-item">
        <div class="detail-label">Tipe</div>
        <div class="detail-value">${item.item_type === 'periodic' ? '⟳ Berkala' : '⏱ Expired'}</div>
      </div>
      <div class="detail-item">
        <div class="detail-label">Kategori</div>
        <div class="detail-value">${item.category}</div>
      </div>
      <div class="detail-item">
        <div class="detail-label">Prioritas</div>
        <div class="detail-value">${item.priority ? priorityDot(item.priority) + priorityLabel(item.priority) : '—'}</div>
      </div>
      <div class="detail-item">
        <div class="detail-label">Lokasi Simpan</div>
        <div class="detail-value">${item.storage_location || '—'}</div>
      </div>
      ${extraInfo}
      ${item.description ? `<div class="detail-item full"><div class="detail-label">Catatan</div><div class="detail-value">${item.description}</div></div>` : ''}
      ${item.link_url ? `<div class="detail-item full"><div class="detail-label">Link</div><div class="detail-value"><a href="${item.link_url}" target="_blank" style="color:var(--accent)">${item.link_url}</a></div></div>` : ''}
    </div>
    <div class="detail-actions">
      ${completeBtn}
      <button class="btn-action btn-edit" onclick="closeDetail();openEdit('${item.id}')">✎ Edit</button>
      <button class="btn-action btn-delete" onclick="deleteItem('${item.id}');closeDetail()">✕ Hapus</button>
    </div>
  `;

  document.getElementById('detail-overlay').classList.add('open');
}

function closeDetail() {
  document.getElementById('detail-overlay').classList.remove('open');
}

function closeDetailOutside(e) {
  if (e.target === document.getElementById('detail-overlay')) closeDetail();
}

// ===== MODAL FORM =====
function openModal() {
  editingId = null;
  document.getElementById('modal-title').textContent = 'Tambah Item Baru';
  document.getElementById('submit-btn').textContent = 'Simpan Item';
  resetForm();
  document.getElementById('modal-overlay').classList.add('open');
  goStep(1);
}

function openEdit(id) {
  const item = allItems.find(i => i.id === id);
  if (!item) return;

  editingId = id;
  document.getElementById('modal-title').textContent = 'Edit Item';
  document.getElementById('submit-btn').textContent = 'Perbarui Item';

  resetForm();

  // Fill form
  document.getElementById('f-name').value = item.name;
  document.getElementById('f-category').value = item.category;
  document.getElementById('f-priority').value = item.priority || '';
  document.getElementById('f-storage').value = item.storage_location || '';
  document.getElementById('f-description').value = item.description || '';
  document.getElementById('f-image-url').value = item.image_url || '';
  document.getElementById('f-link-url').value = item.link_url || '';

  // Set type radio
  const radio = document.querySelector(`input[name="item_type"][value="${item.item_type}"]`);
  if (radio) {
    radio.checked = true;
    switchType(item.item_type);
  }

  if (item.item_type === 'periodic') {
    document.getElementById('f-start-date').value = item.start_date || '';
    document.getElementById('f-last-done').value = item.last_done_date || '';
    document.getElementById('f-interval-value').value = item.interval_value || '';
    document.getElementById('f-interval-unit').value = item.interval_unit || 'months';
    document.getElementById('f-reminder-before').value = item.reminder_days_before ?? 3;
  } else {
    document.getElementById('f-purchase-date').value = item.purchase_date || '';
    document.getElementById('f-expiry-date').value = item.expiry_date || '';
    document.getElementById('f-alert-before').value = item.alert_days_before ?? 7;
  }

  document.getElementById('modal-overlay').classList.add('open');
  goStep(1);
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  editingId = null;
}

function closeModalOutside(e) {
  if (e.target === document.getElementById('modal-overlay')) closeModal();
}

function resetForm() {
  document.getElementById('item-form').reset();
  switchType(null);
  goStep(1);
}

function switchType(type) {
  document.getElementById('periodic-fields').classList.toggle('hidden', type !== 'periodic');
  document.getElementById('expiry-fields').classList.toggle('hidden', type !== 'expiry');
}

function goStep(n) {
  document.querySelectorAll('.form-step').forEach((el, i) => {
    el.classList.toggle('active', i + 1 === n);
  });
  document.querySelectorAll('.step-tab').forEach((el, i) => {
    el.classList.toggle('active', i + 1 === n);
  });
}

// ===== SUBMIT FORM =====
async function submitItem(e) {
  e.preventDefault();

  const type = document.querySelector('input[name="item_type"]:checked')?.value;
  if (!type) {
    showToast('Pilih tipe item terlebih dahulu', 'error');
    goStep(1);
    return;
  }

  const body = {
    name: document.getElementById('f-name').value.trim(),
    category: document.getElementById('f-category').value.trim(),
    item_type: type,
    priority: document.getElementById('f-priority').value || null,
    description: document.getElementById('f-description').value.trim() || null,
    storage_location: document.getElementById('f-storage').value.trim() || null,
    image_url: document.getElementById('f-image-url').value.trim() || null,
    link_url: document.getElementById('f-link-url').value.trim() || null,
  };

  if (type === 'periodic') {
    const iv = document.getElementById('f-interval-value').value;
    if (!iv) { showToast('Interval harus diisi untuk tipe berkala', 'error'); return; }
    body.start_date = document.getElementById('f-start-date').value || null;
    body.last_done_date = document.getElementById('f-last-done').value || null;
    body.interval_value = parseInt(iv);
    body.interval_unit = document.getElementById('f-interval-unit').value;
    body.reminder_days_before = parseInt(document.getElementById('f-reminder-before').value) || 3;
  } else {
    const expiry = document.getElementById('f-expiry-date').value;
    if (!expiry) { showToast('Tanggal expired harus diisi', 'error'); return; }
    body.purchase_date = document.getElementById('f-purchase-date').value || null;
    body.expiry_date = expiry;
    body.alert_days_before = parseInt(document.getElementById('f-alert-before').value) || 7;
  }

  try {
    const url = editingId ? `${API}/items/${editingId}` : `${API}/items`;
    const method = editingId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Gagal menyimpan');
    }

    closeModal();
    showToast(editingId ? 'Item berhasil diperbarui!' : 'Item berhasil ditambahkan!');
    await fetchItems();

    if (currentPage === 'dashboard') loadDashboard();
    else if (currentPage === 'items') renderItemsList();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ===== MARK COMPLETE =====
async function markComplete(e, id) {
  e.stopPropagation();
  try {
    const res = await fetch(`${API}/items/${id}/complete`, { method: 'POST' });
    if (!res.ok) throw new Error('Gagal');
    showToast('Item ditandai selesai! Jadwal berikutnya diperbarui.');
    await fetchItems();
    if (currentPage === 'dashboard') loadDashboard();
    else if (currentPage === 'items') renderItemsList();
  } catch {
    showToast('Gagal memperbarui status', 'error');
  }
}

// ===== DELETE =====
async function deleteItem(id) {
  if (!confirm('Hapus item ini?')) return;
  try {
    const res = await fetch(`${API}/items/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error();
    showToast('Item dihapus.');
    allItems = allItems.filter(i => i.id !== id);
    if (currentPage === 'dashboard') loadDashboard();
    else if (currentPage === 'items') renderItemsList();
  } catch {
    showToast('Gagal menghapus', 'error');
  }
}

// ===== INIT =====
async function init() {
  // Set today date display
  const now = new Date();
  document.getElementById('today-display').textContent = now.toLocaleDateString('id-ID', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });

  // Load initial data
  await fetchItems();
  await loadDashboard();
}

document.addEventListener('DOMContentLoaded', init);
