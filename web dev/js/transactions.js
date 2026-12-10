/**
 * transactions.js
 * Full transaction management: list with search, multi-facet filters, sorting,
 * plus add / edit / delete / view-details. This is the heart of the app.
 *
 * Filter/sort state is kept on `state` (passed in) so it survives page changes.
 */

import { getTransactions, addTransaction, updateTransaction, deleteTransaction, getAccounts, getCategories } from './storage.js';
import { getTransaction } from './calculations.js';
import { formatMoney, formatSigned, formatNumber, todayISO, escapeHTML } from './utils.js';
import { openModal, closeModal, confirmDialog, emptyState, toast } from './ui.js';
import { showPage } from './app.js';

const PAYMENT_METHODS = ['Cash', 'Card', 'UPI', 'Net Banking', 'Cheque'];

export function renderTransactions(state, data) {
  const root = document.getElementById('view-root');
  const cats = getCategories();
  const accts = getAccounts();

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Transactions</h1>
        <p class="page-sub">${getTransactions().length} recorded</p>
      </div>
      <button class="btn btn-primary" id="add-txn-btn">＋ Add transaction</button>
    </div>

    <div class="txn-panel">
      <div class="filter-bar card">
        <input type="search" id="f-search" class="input search-input" placeholder="Search transactions…" value="${escapeHTML(state.txn.search || '')}">
        <select id="f-type" class="input sel">${typeOptions(state.txn.type)}</select>
        <select id="f-cat" class="input sel">${catOptions(cats, state.txn.cat, cats)}</select>
        <select id="f-acc" class="input sel">${accOptions(accts, state.txn.acc)}</select>
        <input type="date" id="f-from" class="input sel" value="${state.txn.from || ''}">
        <input type="date" id="f-to" class="input sel" value="${state.txn.to || ''}">
        <input type="number" id="f-min" class="input sel" placeholder="Min" value="${state.txn.min || ''}">
        <input type="number" id="f-max" class="input sel" placeholder="Max" value="${state.txn.max || ''}">
      </div>

      <div class="list-toolbar">
        <div class="sort-box">
          <label class="muted-sm">Sort</label>
          <select id="f-sort" class="input sel">
            ${['newest','oldest','high','low'].map(s => `<option value="${s}" ${state.txn.sort === s ? 'selected' : ''}>${{newest:'Newest first',oldest:'Oldest first',high:'Highest amount',low:'Lowest amount'}[s]}</option>`).join('')}
          </select>
        </div>
        <div class="filter-actions">
          <span id="f-count" class="muted-sm"></span>
          <button class="link-btn" id="clear-filters">Clear filters</button>
        </div>
      </div>

      <div class="card txn-table-card">
        <div id="txn-list"></div>
      </div>
    </div>
  `;

  // ---- Filters -------------------------------------------------------------
  const f = { search: state.txn.search || '', type: state.txn.type || 'all', cat: state.txn.cat || 'all', acc: state.txn.acc || 'all', from: state.txn.from || '', to: state.txn.to || '', min: state.txn.min || '', max: state.txn.max || '' };

  const apply = () => {
    ['search','type','cat','acc','from','to','min','max'].forEach(k => {
      state.txn[k] = f[k];
    });
    renderList(state, f);
  };

  const bind = (id, key, evt = 'input') => root.querySelector('#' + id).addEventListener(evt, e => { f[key] = e.target.value; apply(); });
  bind('f-search', 'search');
  bind('f-type', 'type'); bind('f-cat', 'cat'); bind('f-acc', 'acc');
  bind('f-from', 'from'); bind('f-to', 'to'); bind('f-min', 'min'); bind('f-max', 'max');
  bind('f-sort', 'sort', 'change');

  root.querySelector('#clear-filters').addEventListener('click', () => {
    Object.assign(f, { search: '', type: 'all', cat: 'all', acc: 'all', from: '', to: '', min: '', max: '' });
    Object.assign(state.txn, { search: '', type: 'all', cat: 'all', acc: 'all', from: '', to: '', min: '', max: '', sort: state.txn.sort || 'newest' });
    refreshFilterInputs(root, f, state.txn);
    apply();
    toast('Filters cleared', 'info');
  });

  root.querySelector('#add-txn-btn').addEventListener('click', () => openForm(state, data, null, root));

  renderList(state, f);
}

// Build the option markup helpers.
function typeOptions(sel) {
  return ['all','income','expense'].map(v => `<option value="${v}" ${sel === v ? 'selected' : ''}>${{all:'All types',income:'Income',expense:'Expense'}[v]}</option>`).join('');
}
function catOptions(cats, sel, ignore) {
  return `<option value="all">All categories</option>` + cats.map(c => `<option value="${c.id}" ${sel === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('');
}
function accOptions(accts, sel) {
  return `<option value="all">All accounts</option>` + accts.map(a => `<option value="${a.id}" ${sel === a.id ? 'selected' : ''}>${escapeHTML(a.name)}</option>`).join('');
}

function refreshFilterInputs(root, f, state) {
  root.querySelector('#f-search').value = f.search;
  root.querySelector('#f-type').value = f.type; root.querySelector('#f-cat').value = f.cat; root.querySelector('#f-acc').value = f.acc;
  root.querySelector('#f-from').value = f.from; root.querySelector('#f-to').value = f.to;
  root.querySelector('#f-min').value = f.min; root.querySelector('#f-max').value = f.max;
  root.querySelector('#f-sort').value = state.sort || 'newest';
}

// Filter + sort pipeline. Every active filter is AND-ed together.
function filtered(transactions, f, sort) {
  let out = transactions.filter(t => {
    if (f.search && !(t.title + ' ' + (t.note || '')).toLowerCase().includes(f.search.toLowerCase())) return false;
    if (f.type !== 'all' && t.type !== f.type) return false;
    if (f.cat !== 'all' && t.categoryId !== f.cat) return false;
    if (f.acc !== 'all' && t.accountId !== f.acc) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (f.min !== '' && t.amount < Number(f.min)) return false;
    if (f.max !== '' && t.amount > Number(f.max)) return false;
    return true;
  });
  out = out.slice();
  switch (sort) {
    case 'oldest': out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); break;
    case 'high': out.sort((a, b) => b.amount - a.amount); break;
    case 'low': out.sort((a, b) => a.amount - b.amount); break;
    case 'newest':
    default: out.sort((a, b) => a.date > b.date ? -1 : a.date < b.date ? 1 : 0); break;
  }
  return out;
}

function renderList(state, f) {
  const box = document.getElementById('txn-list');
  const cats = getCategories();
  const accts = getAccounts();
  const all = getTransactions();
  const list = filtered(all, f, state.txn.sort || 'newest');
  const count = document.getElementById('f-count');
  if (count) count.textContent = `${list.length} of ${all.length}`;

  if (!list.length) { emptyState(box, all.length ? 'No transactions match your filters.' : 'No transactions yet. Add your first one.', '🔍'); return; }

  box.innerHTML = `
    <div class="txn-table">
      <table>
        <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Account</th><th class="r">Amount</th><th class="a"></th></tr></thead>
        <tbody>
          ${list.map(t => {
            const c = cats.find(x => x.id === t.categoryId);
            const a = accts.find(x => x.id === t.accountId);
            const sign = t.type === 'income' ? 'pos' : 'neg';
            return `<tr data-id="${t.id}">
              <td class="muted-sm">${new Date(t.date + 'T00:00:00').toLocaleDateString('en-US',{day:'numeric',month:'short'})}</td>
              <td class="t-title"><strong>${escapeHTML(t.title)}</strong>${t.method ? `<span class="muted-sm"> · ${escapeHTML(t.method)}</span>` : ''}</td>
              <td>${c ? `<span class="cat-chip" style="--c:${c.color}"><i>${c.icon}</i>${escapeHTML(c.name)}</span>` : '<span class="muted-sm">—</span>'}</td>
              <td class="muted-sm">${a ? escapeHTML(a.name) : '—'}</td>
              <td class="r amt ${sign}">${formatSigned(t.type, t.amount)}</td>
              <td class="a">
                <div class="row-actions">
                  <button class="icon-btn" data-view title="View details">👁</button>
                  <button class="icon-btn" data-edit title="Edit">✎</button>
                  <button class="icon-btn danger" data-del title="Delete">🗑</button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;

  box.querySelectorAll('tr[data-id]').forEach(tr => {
    tr.addEventListener('click', () => openDetails(state, data, tr.dataset.id, root));
    tr.querySelector('[data-edit]').addEventListener('click', e => { e.stopPropagation(); openForm(state, data, tr.dataset.id, root); });
    tr.querySelector('[data-del]').addEventListener('click', e => { e.stopPropagation(); doDelete(state, data, tr.dataset.id, root); });
    tr.querySelector('[data-view]').addEventListener('click', e => { e.stopPropagation(); openDetails(state, data, tr.dataset.id, root); });
  });
}

async function doDelete(state, data, id, root) {
  const t = getTransaction(id);
  const ok = await confirmDialog('Delete transaction?', `“${t.title}” (${formatMoney(t.amount)}) will be removed and account balances updated. This cannot be undone.`, 'Delete');
  if (!ok) return;
  deleteTransaction(id);
  toast('Transaction deleted', 'success');
  // Re-read data (accounts/categories may reference it) and re-render.
  renderTransactions(state, data);
}

// ---- Details modal ---------------------------------------------------------
function openDetails(state, data, id, root) {
  const t = getTransaction(id);
  if (!t) return;
  const cats = getCategories(); const accts = getAccounts();
  const c = cats.find(x => x.id === t.categoryId);
  const a = accts.find(x => x.id === t.accountId);
  openModal('Transaction details', `
    <dl class="detail-grid">
      <dt>Title</dt><dd>${escapeHTML(t.title)}</dd>
      <dt>Amount</dt><dd class="${t.type === 'income' ? 'pos' : 'neg'}">${formatSigned(t.type, t.amount)}</dd>
      <dt>Type</dt><dd>${t.type}</dd>
      <dt>Category</dt><dd>${c ? c.icon + ' ' + escapeHTML(c.name) : '—'}</dd>
      <dt>Account</dt><dd>${a ? escapeHTML(a.name) : '—'}</dd>
      <dt>Date</dt><dd>${new Date(t.date + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
      <dt>Method</dt><dd>${t.method ? escapeHTML(t.method) : '—'}</dd>
      <dt>Note</dt><dd>${t.note ? escapeHTML(t.note) : '—'}</dd>
    </dl>`, {
    footer: `<button class="btn btn-ghost" data-x>Close</button>`,
  });
  document.querySelector('.modal [data-x]').addEventListener('click', closeModal);
}

// ---- Add / Edit form -------------------------------------------------------
function openForm(state, data, id, root) {
  const cats = getCategories();
  const accts = getAccounts();
  const existing = id ? getTransaction(id) : null;
  const type = existing ? existing.type : 'expense';

  const body = `
    <form id="txn-form" class="form-grid">
      <div class="type-toggle" role="tablist">
        <button type="button" class="${type === 'expense' ? 'active exp' : ''}" data-settype="expense">Expense</button>
        <button type="button" class="${type === 'income' ? 'active inc' : ''}" data-settype="income">Income</button>
      </div>
      <input type="text" name="title" class="input" placeholder="What was this for?" value="${existing ? escapeHTML(existing.title) : ''}" required>
      <input type="number" name="amount" class="input" placeholder="Amount" step="0.01" min="0.01" value="${existing ? existing.amount : ''}" required>
      <div class="two-col">
        <select name="categoryId" class="input sel" id="cat-select">${catSelectOptions(cats.filter(c => c.type === type), existing ? existing.categoryId : cats.filter(c => c.type === type)[0]?.id)}</select>
        <select name="accountId" class="input sel">${accts.map(a => `<option value="${a.id}" ${existing && existing.accountId === a.id ? 'selected' : (!existing && a.id === accts[0]?.id ? 'selected' : '')}>${escapeHTML(a.name)}</option>`).join('')}</select>
      </div>
      <div class="two-col">
        <input type="date" name="date" class="input sel" value="${existing ? existing.date : todayISO()}" required>
        <select name="method" class="input sel">${PAYMENT_METHODS.map(m => `<option ${existing && existing.method === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
      </div>
      <textarea name="note" class="input" rows="2" placeholder="Note (optional)">${existing ? escapeHTML(existing.note) : ''}</textarea>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="form-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save changes' : 'Add transaction'}</button>
      </div>
    </form>`;

  const m = openModal(existing ? 'Edit transaction' : 'Add transaction', body);
  const form = m.querySelector('#txn-form');

  // Type toggle swaps the category dropdown.
  m.querySelectorAll('[data-settype]').forEach(btn => {
    btn.addEventListener('click', () => {
      m.querySelectorAll('[data-settype]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const nt = btn.dataset.settype;
      form.querySelector('#cat-select').innerHTML = catSelectOptions(cats.filter(c => c.type === nt), cats.filter(c => c.type === nt)[0]?.id);
    });
  });

  m.querySelector('#form-cancel').addEventListener('click', closeModal);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(form);
    // `type` comes from the active toggle, not a form field.
    const payload = {
      title: fd.get('title'), amount: fd.get('amount'),
      type: m.querySelector('[data-settype].active').dataset.settype,
      categoryId: fd.get('categoryId'), accountId: fd.get('accountId'),
      date: fd.get('date'), method: fd.get('method'), note: fd.get('note'),
    };
    try {
      if (existing) updateTransaction(id, payload); else addTransaction(payload);
      toast(existing ? 'Transaction updated' : 'Transaction added', 'success');
      closeModal();
      renderTransactions(state, data);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

function catSelectOptions(cats, sel) {
  return cats.map(c => `<option value="${c.id}" ${sel === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('');
}
