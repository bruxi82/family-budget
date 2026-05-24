/* ═══════════════════════════════════════════════════════════════
   FamilyBudget — Frontend App
   Full Enterprise JavaScript — All 4 Stages
═══════════════════════════════════════════════════════════════ */

'use strict';

// ─── STATE ───────────────────────────────────────────────────────
const state = {
  transactions: [],
  categories: [],
  familyMembers: [],
  summary: null,
  currentTab: 'dashboard',
  filters: { start: '', end: '', user: '' },
  charts: {},
  txType: 'expense'
};

// ─── DOM REFS ─────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

// ─── INIT ─────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initDate();
  initNav();
  initModals();
  initFilters();
  initExport();
  initMobile();
  loadAll();
});

function initDate() {
  const now = new Date();
  $('pageDate').textContent = now.toLocaleDateString('ka-GE', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  // Set default filter to current month
  const y = now.getFullYear(), m = String(now.getMonth() + 1).padStart(2, '0');
  const firstDay = `${y}-${m}-01`;
  const lastDay = new Date(y, now.getMonth() + 1, 0);
  const lastDayStr = `${y}-${m}-${String(lastDay.getDate()).padStart(2, '0')}`;

  $('filterStart').value = firstDay;
  $('filterEnd').value = lastDayStr;
  $('txDate').value = now.toISOString().slice(0, 10);

  state.filters.start = firstDay;
  state.filters.end = lastDayStr;
}

// ─── NAVIGATION ───────────────────────────────────────────────────
function initNav() {
  $$('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      const tab = item.dataset.tab;
      switchTab(tab);
      // Close sidebar on mobile
      if (window.innerWidth <= 768) closeSidebar();
    });
  });

  // "ყველა ->" link
  document.addEventListener('click', e => {
    const link = e.target.closest('.link-all');
    if (link) {
      e.preventDefault();
      const tab = link.dataset.tab;
      if (tab) switchTab(tab);
    }
  });
}

function switchTab(tab) {
  $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.tab === tab));
  $$('.tab-content').forEach(s => s.classList.toggle('active', s.id === `tab-${tab}`));

  const titles = {
    dashboard: 'დაშბორდი',
    transactions: 'ტრანზაქციები',
    analytics: 'ანალიტიკა',
    budget: 'ბიუჯეტი',
    family: 'ოჯახი',
    ai: 'AI ფინანსური მრჩეველი'
  };
  $('pageTitle').textContent = titles[tab] || tab;
  state.currentTab = tab;

  if (tab === 'analytics') renderAnalyticsCharts();
  if (tab === 'budget') renderBudget();
  if (tab === 'family') renderFamily();
}

// ─── MOBILE ───────────────────────────────────────────────────────
function initMobile() {
  $('menuToggle').addEventListener('click', () => toggleSidebar());
  $('sidebarOverlay').addEventListener('click', () => closeSidebar());
  $('btnAddMobile').addEventListener('click', () => openTxModal());
}

function toggleSidebar() {
  $('sidebar').classList.toggle('open');
  $('sidebarOverlay').classList.toggle('open');
}

function closeSidebar() {
  $('sidebar').classList.remove('open');
  $('sidebarOverlay').classList.remove('open');
}

// ─── FILTERS ──────────────────────────────────────────────────────
function initFilters() {
  ['filterStart', 'filterEnd', 'filterUser'].forEach(id => {
    $(id).addEventListener('change', () => {
      state.filters.start = $('filterStart').value;
      state.filters.end = $('filterEnd').value;
      state.filters.user = $('filterUser').value;
      loadAll();
    });
  });

  $('btnFilterClear').addEventListener('click', () => {
    $('filterStart').value = '';
    $('filterEnd').value = '';
    $('filterUser').value = '';
    state.filters = { start: '', end: '', user: '' };
    loadAll();
  });
}

function buildFilterQuery(extra = {}) {
  const p = new URLSearchParams();
  if (state.filters.start) p.set('start_date', state.filters.start);
  if (state.filters.end) p.set('end_date', state.filters.end);
  if (state.filters.user) p.set('user_name', state.filters.user);
  Object.entries(extra).forEach(([k, v]) => { if (v) p.set(k, v); });
  return p.toString() ? '?' + p.toString() : '';
}

// ─── LOAD ALL DATA ────────────────────────────────────────────────
async function loadAll() {
  await Promise.all([
    loadCategories(),
    loadFamilyMembers(),
    loadTransactions(),
    loadSummary()
  ]);
  renderDashboard();
  if (state.currentTab === 'analytics') renderAnalyticsCharts();
  if (state.currentTab === 'budget') renderBudget();
  if (state.currentTab === 'family') renderFamily();
}

async function loadCategories() {
  try {
    const res = await fetch('/api/categories');
    state.categories = await res.json();
    populateCategorySelect();
  } catch (e) { console.error('cats:', e); }
}

async function loadFamilyMembers() {
  try {
    const res = await fetch('/api/family-members');
    state.familyMembers = await res.json();
    populateMemberSelects();
  } catch (e) { console.error('members:', e); }
}

async function loadTransactions() {
  try {
    const res = await fetch('/api/transactions' + buildFilterQuery());
    state.transactions = await res.json();
    renderTransactionTable();
  } catch (e) { console.error('txs:', e); }
}

async function loadSummary() {
  try {
    const q = buildFilterQuery();
    const res = await fetch('/api/analytics/summary' + q);
    state.summary = await res.json();
  } catch (e) { console.error('summary:', e); }
}

// ─── POPULATE SELECTS ─────────────────────────────────────────────
function populateCategorySelect() {
  const sel = $('txCategory');
  const type = state.txType;
  const filtered = state.categories.filter(c => c.type === type);
  sel.innerHTML = filtered.map(c =>
    `<option value="${c.id}" data-name="${c.name}">${c.name}</option>`
  ).join('');
}

function populateMemberSelects() {
  const txSel = $('txUser');
  const filterSel = $('filterUser');
  const opts = state.familyMembers.map(m =>
    `<option value="${m.name}">${m.emoji} ${m.name}</option>`
  ).join('');

  txSel.innerHTML = opts;
  filterSel.innerHTML = `<option value="">ყველა წევრი</option>` + opts;
  filterSel.value = state.filters.user;
}

// ─── DASHBOARD RENDER ─────────────────────────────────────────────
function renderDashboard() {
  if (!state.summary) return;
  const s = state.summary;

  $('kpiIncome').textContent = formatGel(s.total_income);
  $('kpiExpense').textContent = formatGel(s.total_expense);

  const bal = s.balance;
  const balEl = $('kpiBalance');
  balEl.textContent = (bal >= 0 ? '+' : '') + formatGel(bal);
  balEl.style.color = bal >= 0 ? 'var(--income)' : 'var(--expense)';

  const savPct = s.total_income > 0
    ? Math.max(0, Math.round((1 - s.total_expense / s.total_income) * 100))
    : 0;
  $('kpiSavings').textContent = savPct + '%';

  renderCategoryChart();
  renderFamilyChart();
  renderRecentTable();
}

// ─── CHART: CATEGORY ──────────────────────────────────────────────
function renderCategoryChart() {
  const ctx = document.getElementById('chartCategory');
  if (!ctx || !state.summary) return;

  const bycat = state.summary.by_category;
  const expenseEntries = Object.entries(bycat)
    .filter(([, v]) => v.type === 'expense')
    .sort((a, b) => b[1].expense - a[1].expense);

  const labels = expenseEntries.map(([k]) => k);
  const data = expenseEntries.map(([, v]) => v.expense);

  const catColors = state.categories.reduce((acc, c) => {
    acc[c.name] = c.color; return acc;
  }, {});
  const colors = labels.map(l => catColors[l] || '#6366f1');

  if (state.charts.category) state.charts.category.destroy();

  state.charts.category = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'ხარჯი (₾)',
        data,
        backgroundColor: colors.map(c => c + 'cc'),
        borderColor: colors,
        borderWidth: 2,
        borderRadius: 6,
        borderSkipped: false
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: ctx => ` ${formatGel(ctx.parsed.y)}` }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { family: "'Noto Sans Georgian'" }, maxRotation: 30 } },
        y: {
          grid: { color: '#e2e8f0' },
          ticks: {
            font: { family: "'Space Mono'", size: 11 },
            callback: v => v.toLocaleString() + ' ₾'
          }
        }
      }
    }
  });
}

// ─── CHART: FAMILY DOUGHNUT ───────────────────────────────────────
function renderFamilyChart() {
  const ctx = document.getElementById('chartFamily');
  if (!ctx || !state.summary) return;

  const byUser = state.summary.by_user;
  const entries = Object.entries(byUser).filter(([, v]) => v.expense > 0);
  if (entries.length === 0) return;

  const memberMap = state.familyMembers.reduce((acc, m) => {
    acc[m.name] = m; return acc;
  }, {});

  const labels = entries.map(([k]) => {
    const m = memberMap[k];
    return m ? `${m.emoji} ${k}` : k;
  });
  const data = entries.map(([, v]) => v.expense);
  const colors = entries.map(([k]) => memberMap[k]?.color || '#6366f1');

  if (state.charts.family) state.charts.family.destroy();

  state.charts.family = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors.map(c => c + 'dd'),
        borderColor: colors,
        borderWidth: 2,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            font: { family: "'Noto Sans Georgian'", size: 11 },
            padding: 12,
            boxWidth: 12,
            boxHeight: 12,
            borderRadius: 6
          }
        },
        tooltip: {
          callbacks: { label: ctx => ` ${formatGel(ctx.parsed)}` }
        }
      }
    }
  });
}

// ─── RECENT TABLE ─────────────────────────────────────────────────
function renderRecentTable() {
  const tbody = $('recentTableBody');
  const recent = state.transactions.slice(0, 8);

  if (!recent.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-state">ტრანზაქციები ჯერ არ არის</td></tr>`;
    return;
  }

  tbody.innerHTML = recent.map(tx => `
    <tr>
      <td style="color:var(--text-muted);font-size:12px">${formatDate(tx.date)}</td>
      <td>${escHtml(tx.description)}</td>
      <td><span class="user-tag" style="background:${getCatColor(tx.category_name)}22;color:${getCatColor(tx.category_name)}">${escHtml(tx.category_name)}</span></td>
      <td><span class="user-tag">${getMemberEmoji(tx.user_name)} ${escHtml(tx.user_name)}</span></td>
      <td class="amount-${tx.type}">${tx.type === 'income' ? '+' : '−'}${formatGel(tx.amount)}</td>
    </tr>
  `).join('');
}

// ─── TRANSACTION TABLE ────────────────────────────────────────────
function renderTransactionTable() {
  const tbody = $('txTableBody');
  const count = $('txCount');
  count.textContent = `${state.transactions.length} ჩანაწერი`;

  if (!state.transactions.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">ტრანზაქციები ვერ მოიძებნა</td></tr>`;
    return;
  }

  tbody.innerHTML = state.transactions.map(tx => `
    <tr>
      <td style="color:var(--text-muted);font-size:12px;white-space:nowrap">${formatDate(tx.date)}</td>
      <td>${escHtml(tx.description)}</td>
      <td><span class="user-tag" style="background:${getCatColor(tx.category_name)}22;color:${getCatColor(tx.category_name)}">${escHtml(tx.category_name)}</span></td>
      <td><span class="user-tag">${getMemberEmoji(tx.user_name)} ${escHtml(tx.user_name)}</span></td>
      <td><span class="badge badge-${tx.type}">${tx.type === 'income' ? 'შემოსავალი' : 'ხარჯი'}</span></td>
      <td class="amount-${tx.type}">${tx.type === 'income' ? '+' : '−'}${formatGel(tx.amount)}</td>
      <td><button class="btn-delete" data-id="${tx.id}" title="წაშლა">🗑</button></td>
    </tr>
  `).join('');

  tbody.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteTransaction(btn.dataset.id));
  });
}

// ─── ANALYTICS CHARTS ────────────────────────────────────────────
function renderAnalyticsCharts() {
  if (!state.summary) return;
  renderBarChart();
  renderPieChart();
  renderUserBarChart();
}

function renderBarChart() {
  const ctx = document.getElementById('chartBar');
  if (!ctx) return;

  const cats = Object.entries(state.summary.by_category);
  const labels = cats.map(([k]) => k);
  const incomeData = cats.map(([, v]) => v.income || 0);
  const expenseData = cats.map(([, v]) => v.expense || 0);

  if (state.charts.bar) state.charts.bar.destroy();
  state.charts.bar = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'შემოსავალი', data: incomeData, backgroundColor: '#10b98155', borderColor: '#10b981', borderWidth: 2, borderRadius: 5 },
        { label: 'ხარჯი', data: expenseData, backgroundColor: '#ef444455', borderColor: '#ef4444', borderWidth: 2, borderRadius: 5 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { labels: { font: { family: "'Noto Sans Georgian'" }, boxWidth: 12, boxHeight: 12, borderRadius: 6 } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { family: "'Noto Sans Georgian'" }, maxRotation: 30 } },
        y: { grid: { color: '#e2e8f0' }, ticks: { callback: v => v + ' ₾', font: { family: "'Space Mono'", size: 10 } } }
      }
    }
  });
}

function renderPieChart() {
  const ctx = document.getElementById('chartPie');
  if (!ctx || !state.summary) return;

  const { total_income, total_expense } = state.summary;
  if (state.charts.pie) state.charts.pie.destroy();
  state.charts.pie = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['შემოსავალი', 'ხარჯი'],
      datasets: [{
        data: [total_income, total_expense],
        backgroundColor: ['#10b981cc', '#ef4444cc'],
        borderColor: ['#10b981', '#ef4444'],
        borderWidth: 2,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      cutout: '60%',
      plugins: {
        legend: { position: 'bottom', labels: { font: { family: "'Noto Sans Georgian'", size: 11 }, boxWidth: 12, borderRadius: 6 } },
        tooltip: { callbacks: { label: ctx => ` ${formatGel(ctx.parsed)}` } }
      }
    }
  });
}

function renderUserBarChart() {
  const ctx = document.getElementById('chartUserBar');
  if (!ctx || !state.summary) return;

  const byUser = state.summary.by_user;
  const memberMap = state.familyMembers.reduce((acc, m) => { acc[m.name] = m; return acc; }, {});

  const labels = Object.keys(byUser).map(k => {
    const m = memberMap[k];
    return m ? `${m.emoji} ${k}` : k;
  });
  const incomeData = Object.values(byUser).map(v => v.income || 0);
  const expenseData = Object.values(byUser).map(v => v.expense || 0);
  const colors = Object.keys(byUser).map(k => memberMap[k]?.color || '#6366f1');

  if (state.charts.userBar) state.charts.userBar.destroy();
  state.charts.userBar = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'შემოსავალი', data: incomeData, backgroundColor: '#10b98166', borderColor: '#10b981', borderWidth: 2, borderRadius: 5 },
        { label: 'ხარჯი', data: expenseData, backgroundColor: colors.map(c => c + '99'), borderColor: colors, borderWidth: 2, borderRadius: 5 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { font: { family: "'Noto Sans Georgian'" }, boxWidth: 12, borderRadius: 6 } } },
      scales: {
        x: { grid: { display: false }, ticks: { font: { family: "'Noto Sans Georgian'" } } },
        y: { grid: { color: '#e2e8f0' }, ticks: { callback: v => v + ' ₾', font: { family: "'Space Mono'", size: 10 } } }
      }
    }
  });
}

// ─── BUDGET RENDER ────────────────────────────────────────────────
function renderBudget() {
  const container = $('budgetList');
  if (!state.summary) { container.innerHTML = '<div class="empty-state">იტვირთება...</div>'; return; }

  const bs = state.summary.budget_status;
  const allCats = state.categories.filter(c => c.type === 'expense');

  // Cats with limits
  const withLimit = allCats.filter(c => c.monthly_limit);
  const withoutLimit = allCats.filter(c => !c.monthly_limit);

  if (!allCats.length) {
    container.innerHTML = '<div class="empty-state">კატეგორიები ჯერ არ არის. დაამატეთ!</div>';
    return;
  }

  const budgetMap = {};
  bs.forEach(b => { budgetMap[b.category] = b; });

  let html = '';

  withLimit.forEach(cat => {
    const b = budgetMap[cat.name];
    if (!b) return;
    const pct = Math.min(b.percent, 100);
    const status = b.percent >= 100 ? 'over' : b.percent >= 80 ? 'warn' : 'ok';
    const warnMsg = status === 'over'
      ? `<div class="budget-warn-msg over">⚠ ლიმიტი გადააჭარბა! (${b.percent.toFixed(1)}%)</div>`
      : status === 'warn'
      ? `<div class="budget-warn-msg warn">⚡ ლიმიტის 80%-ს მიუახლოვდა (${b.percent.toFixed(1)}%)</div>`
      : '';

    html += `
      <div class="budget-item">
        <div class="budget-item-header">
          <span class="budget-cat-name">
            <span class="budget-cat-dot" style="background:${cat.color}"></span>
            ${escHtml(cat.name)}
          </span>
          <span class="budget-amounts"><strong>${formatGel(b.spent)}</strong> / ${formatGel(b.limit)}</span>
        </div>
        <div class="budget-bar-track">
          <div class="budget-bar-fill ${status}" style="width:${pct}%"></div>
        </div>
        ${warnMsg}
      </div>
    `;
  });

  withoutLimit.forEach(cat => {
    html += `
      <div class="budget-item">
        <div class="budget-item-header">
          <span class="budget-cat-name">
            <span class="budget-cat-dot" style="background:${cat.color}"></span>
            ${escHtml(cat.name)}
          </span>
          <span class="budget-amounts" style="color:var(--text-muted)">ლიმიტი არ არის</span>
        </div>
        <div class="budget-no-limit">
          <button class="btn-set-limit" data-id="${cat.id}" data-name="${escHtml(cat.name)}">+ ლიმიტის დაყენება</button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;

  container.querySelectorAll('.btn-set-limit').forEach(btn => {
    btn.addEventListener('click', () => setLimit(btn.dataset.id, btn.dataset.name));
  });
}

async function setLimit(catId, catName) {
  const val = prompt(`"${catName}" კატეგორიის თვიური ლიმიტი (₾):`);
  if (!val) return;
  const limit = parseFloat(val);
  if (isNaN(limit) || limit < 0) { toast('❌ არასწორი მნიშვნელობა', 'error'); return; }

  try {
    await fetch(`/api/categories/${catId}/limit`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthly_limit: limit })
    });
    toast('✓ ლიმიტი შეინახა', 'success');
    await loadAll();
  } catch (e) {
    toast('❌ შეცდომა', 'error');
  }
}

// ─── FAMILY RENDER ────────────────────────────────────────────────
function renderFamily() {
  const container = $('familyList');
  if (!state.familyMembers.length) {
    container.innerHTML = '<div class="empty-state" style="padding:40px">ოჯახის წევრები ჯერ არ დამატებულა</div>';
    return;
  }

  const byUser = state.summary?.by_user || {};

  container.innerHTML = state.familyMembers.map(m => {
    const stats = byUser[m.name] || { income: 0, expense: 0 };
    return `
      <div class="family-card">
        <button class="family-delete" data-id="${m.id}" title="წაშლა">✕</button>
        <div class="family-avatar" style="background:${m.color}22">
          <span>${m.emoji}</span>
        </div>
        <div class="family-name">${escHtml(m.name)}</div>
        <div class="family-stats">
          <span style="color:var(--income)">↑ ${formatGel(stats.income)}</span>
          &nbsp;
          <span style="color:var(--expense)">↓ ${formatGel(stats.expense)}</span>
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.family-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteFamilyMember(btn.dataset.id));
  });
}

// ─── MODALS ───────────────────────────────────────────────────────
function initModals() {
  // Transaction modal
  $('btnAddTx').addEventListener('click', openTxModal);
  $('txModalClose').addEventListener('click', closeTxModal);
  $('txModalCancel').addEventListener('click', closeTxModal);
  $('txModalSave').addEventListener('click', saveTransaction);
  $('txModal').addEventListener('click', e => { if (e.target === $('txModal')) closeTxModal(); });

  // Type toggle
  $$('.type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.txType = btn.dataset.type;
      populateCategorySelect();
    });
  });

  // Category modal
  $('btnAddCategory').addEventListener('click', openCatModal);
  $('catModalClose').addEventListener('click', closeCatModal);
  $('catModalCancel').addEventListener('click', closeCatModal);
  $('catModalSave').addEventListener('click', saveCategory);
  $('catModal').addEventListener('click', e => { if (e.target === $('catModal')) closeCatModal(); });

  // Member modal
  $('btnAddMember').addEventListener('click', openMemberModal);
  $('memberModalClose').addEventListener('click', closeMemberModal);
  $('memberModalCancel').addEventListener('click', closeMemberModal);
  $('memberModalSave').addEventListener('click', saveMember);
  $('memberModal').addEventListener('click', e => { if (e.target === $('memberModal')) closeMemberModal(); });

  // AI
  $('btnAnalyze').addEventListener('click', runAIAnalysis);

  // Keyboard ESC
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeTxModal(); closeCatModal(); closeMemberModal();
    }
  });
}

function openTxModal() {
  $('txDate').value = new Date().toISOString().slice(0, 10);
  $('txAmount').value = '';
  $('txDesc').value = '';
  state.txType = 'expense';
  $$('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === 'expense'));
  populateCategorySelect();
  $('txModal').classList.add('open');
  setTimeout(() => $('txAmount').focus(), 100);
}

function closeTxModal() { $('txModal').classList.remove('open'); }
function openCatModal() { $('catModal').classList.add('open'); }
function closeCatModal() { $('catModal').classList.remove('open'); $('catName').value = ''; $('catLimit').value = ''; }
function openMemberModal() { $('memberModal').classList.add('open'); }
function closeMemberModal() { $('memberModal').classList.remove('open'); $('memberName').value = ''; $('memberEmoji').value = ''; }

// ─── CRUD ─────────────────────────────────────────────────────────
async function saveTransaction() {
  const amount = parseFloat($('txAmount').value);
  const desc = $('txDesc').value.trim();
  const catEl = $('txCategory');
  const catId = parseInt(catEl.value);
  const catName = catEl.options[catEl.selectedIndex]?.dataset.name || '';
  const userName = $('txUser').value;
  const dateVal = $('txDate').value;

  if (!amount || amount <= 0) { toast('⚠ სწორი თანხა შეიყვანეთ', 'error'); return; }
  if (!desc) { toast('⚠ აღწერა სავალდებულოა', 'error'); return; }
  if (!catId) { toast('⚠ კატეგორია ამოარჩიეთ', 'error'); return; }
  if (!userName) { toast('⚠ ოჯახის წევრი ამოარჩიეთ', 'error'); return; }

  const btn = $('txModalSave');
  btn.disabled = true; btn.textContent = '...';

  try {
    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount, description: desc, category_id: catId, category_name: catName,
        type: state.txType, user_name: userName,
        date: dateVal ? new Date(dateVal).toISOString() : null
      })
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail); }
    toast('✓ ტრანზაქცია შენახულია', 'success');
    closeTxModal();
    await loadAll();
  } catch (e) {
    toast(`❌ ${e.message || 'შეცდომა'}`, 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'შენახვა';
  }
}

async function deleteTransaction(id) {
  if (!confirm('ნამდვილად წაშლოთ ეს ტრანზაქცია?')) return;
  try {
    await fetch(`/api/transactions/${id}`, { method: 'DELETE' });
    toast('✓ წაიშალა', 'success');
    await loadAll();
  } catch (e) { toast('❌ შეცდომა', 'error'); }
}

async function saveCategory() {
  const name = $('catName').value.trim();
  const type = $('catType').value;
  const color = $('catColor').value;
  const limitVal = $('catLimit').value;
  const monthly_limit = limitVal ? parseFloat(limitVal) : null;

  if (!name) { toast('⚠ სახელი სავალდებულოა', 'error'); return; }

  try {
    const res = await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, type, color, monthly_limit })
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail); }
    toast('✓ კატეგორია დაემატა', 'success');
    closeCatModal();
    await loadAll();
  } catch (e) {
    toast(`❌ ${e.message || 'შეცდომა'}`, 'error');
  }
}

async function saveMember() {
  const name = $('memberName').value.trim();
  const emoji = $('memberEmoji').value.trim() || '👤';
  const color = $('memberColor').value;

  if (!name) { toast('⚠ სახელი სავალდებულოა', 'error'); return; }

  try {
    const res = await fetch('/api/family-members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, emoji, color })
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail); }
    toast('✓ წევრი დაემატა', 'success');
    closeMemberModal();
    await loadAll();
  } catch (e) {
    toast(`❌ ${e.message || 'შეცდომა'}`, 'error');
  }
}

async function deleteFamilyMember(id) {
  if (!confirm('ნამდვილად წაშლოთ ოჯახის წევრი?')) return;
  try {
    await fetch(`/api/family-members/${id}`, { method: 'DELETE' });
    toast('✓ წევრი წაიშალა', 'success');
    await loadAll();
  } catch (e) { toast('❌ შეცდომა', 'error'); }
}

// ─── EXPORT ───────────────────────────────────────────────────────
function initExport() {
  $('btnExportExcel').addEventListener('click', () => exportFile('excel'));
  $('btnExportPDF').addEventListener('click', () => exportFile('pdf'));
}

function exportFile(type) {
  const q = buildFilterQuery();
  const url = `/api/export/${type}${q}`;
  const a = document.createElement('a');
  a.href = url; a.download = ''; a.click();
  toast(`📥 ${type.toUpperCase()} ჩამოიტვირთება...`, 'success');
}

// ─── AI ANALYSIS ──────────────────────────────────────────────────
async function runAIAnalysis() {
  const apiKey = $('geminiApiKey').value.trim();

  $('aiLoading').style.display = 'block';
  $('aiResultCard').style.display = 'none';
  $('btnAnalyze').disabled = true;

  try {
    const res = await fetch('/api/ai/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey || null })
    });

    if (!res.ok) {
      const e = await res.json();
      throw new Error(e.detail || 'AI შეცდომა');
    }

    const data = await res.json();
    const html = typeof marked !== 'undefined'
      ? marked.parse(data.analysis)
      : data.analysis.replace(/\n/g, '<br>');

    $('aiResultBody').innerHTML = html;
    $('aiResultTime').textContent = new Date().toLocaleString('ka-GE');
    $('aiResultCard').style.display = 'block';
    toast('✦ AI ანალიზი მზადაა', 'success');
  } catch (e) {
    toast(`❌ ${e.message}`, 'error');
  } finally {
    $('aiLoading').style.display = 'none';
    $('btnAnalyze').disabled = false;
  }
}

// ─── HELPERS ──────────────────────────────────────────────────────
function formatGel(amount) {
  return (amount || 0).toLocaleString('ka-GE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₾';
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('ka-GE', { day: '2-digit', month: 'short', year: '2-digit' });
}

function escHtml(str) {
  const d = document.createElement('div');
  d.textContent = str || '';
  return d.innerHTML;
}

function getCatColor(catName) {
  const cat = state.categories.find(c => c.name === catName);
  return cat?.color || '#6366f1';
}

function getMemberEmoji(name) {
  const m = state.familyMembers.find(m => m.name === name);
  return m?.emoji || '👤';
}

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toastContainer').appendChild(el);
  setTimeout(() => {
    el.style.animation = 'toastOut .25s ease forwards';
    setTimeout(() => el.remove(), 300);
  }, 3000);
}
