/**
 * analytics.js
 * A focused analytics view: monthly income/expense/savings, the top spending
 * category, average daily spend, and category distribution. Uses the same
 * derived-number helpers as the dashboard and adds two more charts.
 */

import { getCategories, getTransactions } from './storage.js';
import { monthlySeries, topSpendingCategory, averageDailySpending } from './calculations.js';
import { lastNMonths, monthLabel, formatMoney, rangeForFilter } from './utils.js';

const charts = {};
function destroy(n) { if (charts[n]) { charts[n].destroy(); charts[n] = null; } }

export function renderAnalytics(state, data) {
  const root = document.getElementById('view-root');
  const months = lastNMonths(6);
  const series = monthlySeries(months);
  const now = months[months.length - 1];
  const { start, end } = rangeForFilter('month', now);
  const topCat = topSpendingCategory(start, end, getCategories());
  const avg = averageDailySpending(start, end);
  const cats = getCategories();

  // Category distribution across the whole range (all expense categories used).
  const dist = distAll(cats);

  root.innerHTML = `
    <div class="page-head">
      <div><h1 class="page-title">Analytics</h1><p class="page-sub">How your money behaves over time</p></div>
    </div>

    <div class="stat-strip">
      ${metric('This month income', series[series.length - 1].income)}
      ${metric('This month expenses', series[series.length - 1].expense)}
      ${metric('This month savings', series[series.length - 1].income - series[series.length - 1].expense)}
      ${metric('Top category', topCat ? `${topCat.category.icon} ${topCat.category.name}` : '—', true)}
      ${metric('Avg daily spend', avg.count ? avg.avg : 0, false, `${avg.count} txn over ${avg.days} days`)}
    </div>

    <div class="charts-grid">
      <div class="card chart-card span-2">
        <div class="card-title"><span>Income vs Expense History</span><span class="muted-sm">6 months</span></div>
        <div class="chart-box"><canvas id="an-hist"></canvas></div>
      </div>
      <div class="card chart-card">
        <div class="card-title"><span>Savings Trend</span><span class="muted-sm">6 months</span></div>
        <div class="chart-box"><canvas id="an-savings"></canvas></div>
      </div>
      <div class="card chart-card">
        <div class="card-title"><span>Category Distribution</span><span class="muted-sm">all time</span></div>
        <div class="chart-box"><canvas id="an-dist"></canvas></div>
      </div>
    </div>`;

  const c = chartColors();
  const labels = months.map(monthLabel);

  destroy('hist');
  charts.hist = new Chart(document.getElementById('an-hist'), {
    type: 'bar',
    data: { labels, datasets: [
      { label: 'Income', data: series.map(s => s.income), backgroundColor: c.income, borderRadius: 6 },
      { label: 'Expenses', data: series.map(s => s.expense), backgroundColor: c.expense, borderRadius: 6 },
    ] },
    options: opts(c),
  });

  destroy('savings');
  charts.savings = new Chart(document.getElementById('an-savings'), {
    type: 'line',
    data: { labels, datasets: [{ label: 'Savings', data: series.map(s => s.income - s.expense), borderColor: '#4a90d9', backgroundColor: hexA('#4a90d9', 0.14), tension: 0.35, fill: true, borderWidth: 2 }] },
    options: opts(c),
  });

  destroy('dist');
  const d = dist.length ? dist : [{ label: 'No data', val: 1, color: '#98a1ad' }];
  charts.dist = new Chart(document.getElementById('an-dist'), {
    type: 'doughnut',
    data: { labels: d.map(x => x.label), datasets: [{ data: d.map(x => x.val), backgroundColor: d.map(x => x.color), borderWidth: 0 }] },
    options: { cutout: '58%', maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: c.text, boxWidth: 10, usePointStyle: true } }, tooltip: tooltip(c) } },
  });
}

// Aggregate each expense category's all-time total for the distribution chart.
function distAll(cats) {
  const totals = {};
  for (const t of getTransactions()) {
    if (t.type !== 'expense' || !t.categoryId) continue;
    totals[t.categoryId] = (totals[t.categoryId] || 0) + Number(t.amount);
  }
  return Object.entries(totals)
    .map(([id, val]) => {
      const c = cats.find(x => x.id === id);
      return { label: c ? c.name : 'Other', val, color: c ? c.color : '#7c879a' };
    })
    .sort((a, b) => b.val - a.val)
    .slice(0, 8);
}

function metric(label, value, isText = false, note) {
  return `
    <div class="metric">
      <span class="muted-sm">${label}</span>
      <strong>${isText ? value : formatMoney(value)}</strong>
      ${note ? `<span class="muted-sm metric-note">${note}</span>` : ''}
    </div>`;
}

function chartColors() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  return { grid: dark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)', text: dark ? '#94a3b8' : '#64748b', income: '#3fae7a', expense: '#e0637c' };
}
function hexA(hex, a) {
  const h = hex.replace('#', ''); const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h; const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function opts(c) {
  return { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top', align: 'end', labels: { color: c.text, usePointStyle: true, boxWidth: 8 } }, tooltip: tooltip(c) }, scales: { x: { grid: { display: false }, ticks: { color: c.text } }, y: { grid: { color: c.grid }, ticks: { color: c.text, callback: v => formatMoney(v) }, beginAtZero: true } } };
}
function tooltip(c) {
  return { callbacks: { label: ctx => `${ctx.dataset.label || ctx.label}: ${formatMoney(ctx.parsed.y ?? ctx.parsed)}` }, backgroundColor: 'rgba(15,23,42,0.9)', titleColor: '#fff', bodyColor: '#cbd5e1', padding: 10, cornerRadius: 8 };
}
