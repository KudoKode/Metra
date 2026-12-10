/**
 * dashboard.js
 * Renders the home dashboard: summary cards, charts, and recent transactions.
 * Charts are tracked in a module-level registry so we can destroy them before
 * re-rendering (avoids the "Canvas in use" Chart.js error on refresh).
 */

import { summaryForRange, currentMonthSavings, expenseByCategory, recentTransactions } from './calculations.js';
import { getCategories, getTransactions } from './storage.js';
import { rangeForFilter, formatMoney, formatSigned, RANGE_LABELS, lastNMonths, monthLabel } from './utils.js';
import { emptyState } from './ui.js';
import { saveSettingsAndRerender, showPage } from './app.js';

const charts = {};
function destroy(name) { if (charts[name]) { charts[name].destroy(); charts[name] = null; } }

function chartColors() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  return { grid: dark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)', text: dark ? '#94a3b8' : '#64748b', income: '#3fae7a', expense: '#e0637c' };
}

export function renderDashboard(state, data) {
  const root = document.getElementById('view-root');
  const range = data.settings.defaultRange;
  const { start, end } = rangeForFilter(range);
  const s = summaryForRange(start, end);
  const cm = currentMonthSavings();
  const prev = s.prev && s.prev.hasData ? s.prev : null;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Dashboard</h1>
        <p class="page-sub">Your money at a glance</p>
      </div>
    </div>

    <div class="range-picker" id="range-picker">
      ${Object.keys(RANGE_LABELS).map(r =>
        `<button class="chip ${r === range ? 'active' : ''}" data-range="${r}">${RANGE_LABELS[r]}</button>`).join('')}
    </div>

    <div class="summary-grid">
      ${summaryCard('Total Balance', s.balance, '💰', 'balance', prev ? s.prev.balance : null, prev ? 'vs last period' : 'all periods')}
      ${summaryCard('Total Income', s.income, '📈', 'income', prev ? prev.income : null, prev ? 'vs last period' : 'this range')}
      ${summaryCard('Total Expenses', s.expense, '📉', 'expense', prev ? prev.expense : null, prev ? 'vs last period' : 'this range')}
      ${summaryCard('Monthly Savings', cm.savings, '🏦', 'savings', null, 'this month')}
    </div>

    <div class="charts-grid">
      <div class="card chart-card">
        <div class="card-title"><span>Income vs Expenses</span><span class="muted-sm">${RANGE_LABELS[range]}</span></div>
        <div class="chart-box"><canvas id="chart-ix-e"></canvas></div>
      </div>
      <div class="card chart-card">
        <div class="card-title"><span>Expense Breakdown</span><span class="muted-sm">by category</span></div>
        <div class="chart-box"><canvas id="chart-doughnut"></canvas></div>
      </div>
      <div class="card chart-card span-2">
        <div class="card-title"><span>Monthly Spending Trend</span><span class="muted-sm">last 6 months</span></div>
        <div class="chart-box"><canvas id="chart-trend"></canvas></div>
      </div>
    </div>

    <div class="card">
      <div class="card-title between">
        <span>Recent Transactions</span>
        <button class="link-btn" id="view-all-btn">View all →</button>
      </div>
      <div id="recent-txns"></div>
    </div>
  `;

  root.querySelector('#range-picker').addEventListener('click', e => {
    const btn = e.target.closest('[data-range]');
    if (!btn) return;
    data.settings.defaultRange = btn.dataset.range;
    saveSettingsAndRerender();
  });
  root.querySelector('#view-all-btn').addEventListener('click', () => showPage('transactions'));

  renderRecent(root);
  renderCharts(s, start, end);
}

/**
 * Build the "vs last period" delta badge for a summary card.
 * For income/balance a rise is good (▲ green); for expense a rise is bad (▲ red).
 * Returns '' when there is no meaningful comparison (avoids misleading %).
 */
function deltaBadge(value, prev, kind) {
  if (prev === null || prev === undefined) return '';
  const diff = value - prev;
  if (!prev && diff === 0) return '<span class="delta">no change</span>';
  const up = diff > 0;
  const down = diff < 0;
  const cls = up ? 'up' : down ? 'down' : '';
  // For expenses, "up" is the bad direction — colour it red regardless of the arrow.
  const good = kind === 'expense' ? down : up;
  const arrow = up ? '▲' : down ? '▼' : '';
  const pct = prev ? `${Math.abs(Math.round((diff / prev) * 100))}%` : '';
  const colorCls = up || down ? (good ? 'delta good' : 'delta bad') : 'delta';
  return `<span class="${colorCls}">${arrow} ${pct}</span>`;
}

function summaryCard(label, value, icon, kind, prevValue, caption) {
  const tone = kind === 'expense' ? 'neg' : kind === 'income' || kind === 'balance' ? 'pos' : 'neutral';
  const showMinus = kind === 'expense';
  const minus = showMinus ? '−' : (value < 0 ? '−' : '');
  return `
    <div class="card stat-card ${tone}">
      <div class="stat-top"><span class="stat-label">${label}</span><span class="stat-ic">${icon}</span></div>
      <div class="stat-value">${minus}${formatMoney(Math.abs(value))}</div>
      <div class="stat-foot"><span class="muted-sm">${caption}</span>${deltaBadge(value, prevValue, kind)}</div>
    </div>`;
}

function renderRecent(root) {
  const box = root.querySelector('#recent-txns');
  const list = recentTransactions(6);
  const cats = getCategories();
  if (!list.length) { emptyState(box, 'No transactions yet. Add your first one to get started.', '🧾'); return; }
  box.innerHTML = `<ul class="txn-list">` + list.map(t => txnRow(t, cats)).join('') + `</ul>`;
}

function txnRow(t, cats) {
  const c = cats.find(x => x.id === t.categoryId);
  const sign = t.type === 'income' ? 'pos' : 'neg';
  const dt = new Date(t.date + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  return `
    <li class="txn-row">
      <span class="txn-ic" style="background:${c ? c.color : '#98a1ad'}22;color:${c ? c.color : '#64748b'}">${c ? c.icon : '🧾'}</span>
      <div class="txn-main"><strong>${c ? c.name : 'Uncategorised'}</strong><span class="muted-sm">${dt}</span></div>
      <span class="txn-amt ${sign}">${formatSigned(t.type, t.amount)}</span>
    </li>`;
}

function renderCharts(s, start, end) {
  const c = chartColors();
  const cats = getCategories();

  destroy('ix');
  charts.ix = new Chart(document.getElementById('chart-ix-e'), {
    type: 'bar',
    data: { labels: ['Income', 'Expenses'], datasets: [{ data: [s.income, s.expense], backgroundColor: [c.income, c.expense], borderRadius: 8, barThickness: 48 }] },
    options: barOpts(c),
  });

  destroy('dough');
  const breakdown = expenseByCategory(start, end, cats);
  const dough = breakdown.length ? breakdown : [{ category: { name: 'No expenses', color: '#98a1ad' }, amount: 1 }];
  charts.dough = new Chart(document.getElementById('chart-doughnut'), {
    type: 'doughnut',
    data: { labels: dough.map(d => d.category.name), datasets: [{ data: dough.map(d => d.amount), backgroundColor: dough.map(d => d.category.color), borderWidth: 0 }] },
    options: {
      cutout: '62%', maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: c.text, boxWidth: 10, usePointStyle: true, padding: 12, font: { size: 12 } } },
        tooltip: tooltipOpts(),
      },
    },
  });

  destroy('trend');
  const months = lastNMonths(6);
  charts.trend = new Chart(document.getElementById('chart-trend'), {
    type: 'line',
    data: {
      labels: months.map(monthLabel),
      datasets: [
        { label: 'Income', data: months.map(m => monthIncome(m)), borderColor: c.income, backgroundColor: hexA(c.income, 0.12), tension: 0.35, fill: true, borderWidth: 2 },
        { label: 'Expenses', data: months.map(m => monthExpense(m)), borderColor: c.expense, backgroundColor: hexA(c.expense, 0.12), tension: 0.35, fill: true, borderWidth: 2 },
      ],
    },
    options: lineOpts(c),
  });
}

// Income / expense totals for a specific calendar month.
function monthIncome(m) { return getTransactions().filter(t => t.date.startsWith(m) && t.type === 'income').reduce((s, t) => s + Number(t.amount), 0); }
function monthExpense(m) { return getTransactions().filter(t => t.date.startsWith(m) && t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0); }

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function barOpts(c) {
  return {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: tooltipOpts() },
    scales: {
      x: { grid: { display: false }, ticks: { color: c.text }, border: { display: false } },
      y: { grid: { color: c.grid }, ticks: { color: c.text, callback: v => formatMoney(v) }, border: { display: false }, beginAtZero: true },
    },
  };
}
function lineOpts(c) {
  return {
    responsive: true, maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { position: 'top', align: 'end', labels: { color: c.text, usePointStyle: true, boxWidth: 8 } }, tooltip: tooltipOpts() },
    scales: {
      x: { grid: { display: false }, ticks: { color: c.text }, border: { display: false } },
      y: { grid: { color: c.grid }, ticks: { color: c.text, callback: v => formatMoney(v) }, border: { display: false }, beginAtZero: true },
    },
  };
}
function tooltipOpts() {
  return { callbacks: { label: ctx => `${ctx.dataset.label || ctx.label}: ${formatMoney(ctx.parsed.y ?? ctx.parsed)}` }, backgroundColor: 'rgba(15,23,42,0.9)', titleColor: '#fff', bodyColor: '#cbd5e1', padding: 10, cornerRadius: 8 };
}
