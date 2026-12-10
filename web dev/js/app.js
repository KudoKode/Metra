/**
 * app.js
 * Application entry point and router. It:
 *   1. Initializes storage + theme + currency on boot.
 *   2. Builds the shell (sidebar, top bar, mobile nav) and wires navigation.
 *   3. Lazily loads each page module and renders it into #view-root.
 *   4. Exposes helpers pages use to jump around or refresh shared data.
 *
 * Keeping routing + shell here means the page modules only render their own
 * view — no duplicated navigation logic.
 */

import { initStorage, getSettings, saveSettings } from './storage.js';
import { setCurrency } from './utils.js';
import { applyTheme } from './settings.js';

const PAGES = {
  dashboard: () => import('./dashboard.js').then(m => m.renderDashboard),
  transactions: () => import('./transactions.js').then(m => m.renderTransactions),
  accounts: () => import('./accounts.js').then(m => m.renderAccounts),
  categories: () => import('./categories.js').then(m => m.renderCategories),
  budgets: () => import('./budgets.js').then(m => m.renderBudgets),
  analytics: () => import('./analytics.js').then(m => m.renderAnalytics),
  settings: () => import('./settings.js').then(m => m.renderSettings),
};

// In-memory copy of settings so pages read it without re-hitting LocalStorage.
let data = { settings: null };

// Persisted filter state for the transactions page, so it survives navigation.
const state = { txn: {} };

// Which page is showing, so we can re-render it after a data change.
let currentPage = 'dashboard';

// ---- Boot ------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', async () => {
  initStorage();
  data.settings = getSettings();
  setCurrency(data.settings.currency);
  applyTheme(data.settings.theme);

  buildShell();
  wireGlobalControls();
  await showPage(currentPage);
});

// ---- Shell -----------------------------------------------------------------
function buildShell() {
  const nav = [
    ['dashboard', 'Dashboard', '📊'],
    ['transactions', 'Transactions', '🧾'],
    ['accounts', 'Accounts', '🏦'],
    ['categories', 'Categories', '🏷️'],
    ['budgets', 'Budgets', '🎯'],
    ['analytics', 'Analytics', '📈'],
    ['settings', 'Settings', '⚙️'],
  ];
  document.getElementById('sidebar-nav').innerHTML =
    nav.map(([id, label, icon]) =>
      `<button class="nav-item ${id === currentPage ? 'active' : ''}" data-page="${id}"><span class="nav-ic">${icon}</span><span>${label}</span></button>`).join('');

  document.getElementById('mobile-nav').innerHTML =
    nav.map(([id, label, icon]) =>
      `<button class="mnav-item" data-page="${id}"><span class="mnav-ic">${icon}</span><span>${label}</span></button>`).join('');
}

function wireGlobalControls() {
  document.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => showPage(btn.dataset.page));
  });
  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

  const fab = document.getElementById('fab');
  if (fab) fab.addEventListener('click', () => showPage('transactions'));
}

async function toggleTheme() {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  data.settings.theme = next;
  applyTheme(next);
  saveSettings(data.settings);
  // Re-render so charts pick up the new colors.
  renderCurrentPage();
}

// ---- Routing ---------------------------------------------------------------
export async function showPage(name) {
  if (!PAGES[name]) name = 'dashboard';
  currentPage = name;
  markActiveNav(name);

  // Show a subtle loading indicator while the module loads (first time only).
  const root = document.getElementById('view-root');
  if (!root.dataset.ready) {
    root.innerHTML = `<div class="loading"><span class="spinner"></span> Loading…</div>`;
  }

  try {
    const render = await PAGES[name]();
    // A short tick so the loading state paints before we replace it.
    await new Promise(r => requestAnimationFrame(r));
    render(state, data);
    root.dataset.ready = '1';
  } catch (err) {
    console.error(err);
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><p>Something went wrong: ${err.message}</p></div>`;
  }
}

export function renderCurrentPage() {
  // Re-render whatever page is showing without re-adding "loading".
  const root = document.getElementById('view-root');
  root.dataset.ready = '1';
  PAGES[currentPage]().then(render => render(state, data)).catch(err => {
    root.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><p>${err.message}</p></div>`;
  });
}

// Called from the dashboard after it changes the default range in settings.
export function saveSettingsAndRerender() {
  saveSettings(data.settings);
  setCurrency(data.settings.currency);
  renderCurrentPage();
}

export function refreshData() {
  data.settings = getSettings();
}

function markActiveNav(name) {
  document.querySelectorAll('.nav-item, .mnav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === name);
  });
  const title = { dashboard: 'Dashboard', transactions: 'Transactions', accounts: 'Accounts', categories: 'Categories', budgets: 'Budgets', analytics: 'Analytics', settings: 'Settings' }[name];
  const t = document.getElementById('topbar-title');
  if (t) t.textContent = title;
  // Hide the mobile nav label overlap when in settings etc.
}
