/**
 * ui.js
 * Shared UI primitives: toasts, modals, confirm dialogs, and small DOM helpers.
 * Centralizing these keeps the page modules from reinventing the same markup.
 */

import { escapeHTML } from './utils.js';

// ---- Toast notifications ---------------------------------------------------
export function toast(message, type = 'info') {
  let host = document.getElementById('toast-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toast-host';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
  el.innerHTML = `<span class="toast-ic">${icons[type] || icons.info}</span><span>${escapeHTML(message)}</span>`;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

// ---- Modal -----------------------------------------------------------------
// A reusable modal shell. `openModal(html, opts)` fills #modal-root and shows it.
export function openModal(title, bodyHTML, opts = {}) {
  const root = document.getElementById('modal-root');
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `
    <div class="modal-backdrop" data-close></div>
    <div class="modal-card" role="dialog" aria-modal="true">
      <div class="modal-head">
        <h3>${escapeHTML(title)}</h3>
        <button class="icon-btn modal-close" data-close aria-label="Close">✕</button>
      </div>
      <div class="modal-body">${bodyHTML}</div>
      <div class="modal-foot ${opts.footer ? '' : 'hidden'}"></div>
    </div>`;
  if (opts.footer) m.querySelector('.modal-foot').innerHTML = opts.footer;
  root.appendChild(m);
  requestAnimationFrame(() => m.classList.add('show'));
  m.addEventListener('click', e => { if (e.target.hasAttribute('data-close')) closeModal(); });
  return m;
}

export function closeModal() {
  const m = document.querySelector('.modal.show, .modal');
  if (m) {
    m.classList.remove('show');
    setTimeout(() => m.remove(), 200);
  }
}

// Confirm dialog returns a Promise<true> when confirmed.
export function confirmDialog(title, message, confirmLabel = 'Delete', danger = true) {
  return new Promise(resolve => {
    const m = openModal(title, `<p class="confirm-msg">${escapeHTML(message)}</p>`, {
      footer: `
        <button class="btn btn-ghost" data-cancel>Cancel</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${escapeHTML(confirmLabel)}</button>`,
    });
    const done = v => { m.querySelector('[data-cancel]').remove(); m.querySelector('[data-confirm]').remove(); resolve(v); closeModal(); };
    m.querySelector('[data-cancel]').addEventListener('click', () => done(false));
    m.querySelector('[data-confirm]').addEventListener('click', () => done(true));
  });
}

// ---- Empty state -----------------------------------------------------------
export function emptyState(container, message, icon = '🧾') {
  container.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">${icon}</div>
      <p>${escapeHTML(message)}</p>
    </div>`;
}

// ---- Formatting helpers re-exported for convenience ------------------------
export { escapeHTML };
