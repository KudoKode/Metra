/**
 * accounts.js
 * Simple account management. Balances are always *derived* from transactions
 * (opening balance + net of that account's transactions), never stored, so
 * editing or deleting a transaction automatically keeps them in sync.
 */

import { getAccounts, addAccount, updateAccount, deleteAccount, accountBalance } from './storage.js';
import { formatMoney } from './utils.js';
import { openModal, closeModal, confirmDialog, toast } from './ui.js';

const ACCOUNT_TYPES = [
  { type: 'cash', label: 'Cash', icon: '💵' },
  { type: 'bank', label: 'Bank Account', icon: '🏦' },
  { type: 'savings', label: 'Savings Account', icon: '🐖' },
  { type: 'upi', label: 'UPI', icon: '📱' },
  { type: 'credit', label: 'Credit Card', icon: '💳' },
];

export function renderAccounts(state, data) {
  const root = document.getElementById('view-root');
  const accts = getAccounts();
  const total = accts.reduce((s, a) => s + accountBalance(a.id), 0);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Accounts</h1>
        <p class="page-sub">Combined balance: <strong class="${total < 0 ? 'neg' : ''}">${formatMoney(total)}</strong></p>
      </div>
      <button class="btn btn-primary" id="add-acc-btn">＋ Add account</button>
    </div>

    <div class="card" id="acc-list"></div>`;

  const box = root.querySelector('#acc-list');
  if (!accts.length) { box.innerHTML = `<div class="empty-state"><div class="empty-icon">🏦</div><p>No accounts yet.</p></div>`; }
  else {
    box.innerHTML = `<div class="acc-grid">` + accts.map(a => {
      const bal = accountBalance(a.id);
      const meta = ACCOUNT_TYPES.find(x => x.type === a.type) || {};
      return `
        <div class="acc-card" data-id="${a.id}">
          <div class="acc-top">
            <span class="acc-ic">${a.icon || meta.icon || '🏦'}</span>
            <div><strong>${escapeName(a.name)}</strong><span class="muted-sm">${meta.label || a.type}</span></div>
          </div>
          <div class="acc-bal ${bal < 0 ? 'neg' : ''}">${formatMoney(bal)}</div>
          <div class="acc-actions">
            <button class="link-btn" data-edit>Edit</button>
            <button class="link-btn danger" data-del>Delete</button>
          </div>
        </div>`;
    }).join('') + `</div>`;

    box.querySelectorAll('.acc-card').forEach(card => {
      card.querySelector('[data-edit]').addEventListener('click', () => openForm(state, data, card.dataset.id));
      card.querySelector('[data-del]').addEventListener('click', () => doDelete(state, data, card.dataset.id));
    });
  }

  root.querySelector('#add-acc-btn').addEventListener('click', () => openForm(state, data, null));
}

async function doDelete(state, data, id) {
  const a = getAccounts().find(x => x.id === id);
  const ok = await confirmDialog('Delete account?', `“${a.name}” will be removed. Its transactions will remain but become unlinked.`, 'Delete');
  if (!ok) return;
  deleteAccount(id);
  toast('Account deleted', 'success');
  renderAccounts(state, data);
}

function openForm(state, data, id) {
  const existing = getAccounts().find(a => a.id === id) || null;
  const typeOpts = ACCOUNT_TYPES.map(x => `<label class="acc-type-opt"><input type="radio" name="type" value="${x.type}" ${(!existing || existing.type === x.type) ? 'checked' : ''} data-icon="${x.icon}"><span>${x.icon} ${x.label}</span></label>`).join('');

  const body = `
    <form id="acc-form" class="form-grid">
      <input type="text" name="name" class="input" placeholder="Account name" value="${existing ? escapeName(existing.name) : ''}" required>
      <div class="acc-type-grid">${typeOpts}</div>
      <input type="number" name="openingBalance" class="input" placeholder="Opening balance" step="0.01" value="${existing ? existing.openingBalance : 0}">
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="acc-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save changes' : 'Add account'}</button>
      </div>
    </form>`;

  const m = openModal(existing ? 'Edit account' : 'Add account', body);
  const form = m.querySelector('#acc-form');
  const iconInput = () => { const r = form.querySelector('input[name=type]:checked'); return r ? r.dataset.icon : '🏦'; };

  m.querySelector('#acc-cancel').addEventListener('click', closeModal);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = { name: fd.get('name'), type: fd.get('type'), icon: iconInput(), openingBalance: fd.get('openingBalance') };
    try {
      if (existing) updateAccount(id, payload); else addAccount(payload);
      toast(existing ? 'Account updated' : 'Account added', 'success');
      closeModal();
      renderAccounts(state, data);
    } catch (err) { toast(err.message, 'error'); }
  });
}

function escapeName(s) { return String(s == null ? '' : s).replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
