/**
 * categories.js
 * Category management: add / edit / delete custom & built-in categories with
 * icons and colors. In-use categories cannot be deleted outright — the user
 * must reassign their transactions to another category first.
 */

import { getCategories, addCategory, updateCategory, deleteCategory, categoryUsageCount } from './storage.js';
import { openModal, closeModal, confirmDialog, toast } from './ui.js';
import { escapeHTML } from './utils.js';

const EMOJI_CHOICES = ['🍔','🚌','🛍️','🎬','📚','🩺','💡','✈️','📦','💼','🧑‍💻','🏪','📈','🎁','🏷️','🎮','🐾','⚽','☕','💊'];
const COLORS = ['#e0637c','#3b9fb8','#9b7bdc','#e0a13a','#4a90d9','#4fae8a','#7c879a','#d97b6a','#c77dff','#f0a44a'];

export function renderCategories(state, data) {
  const root = document.getElementById('view-root');
  const cats = getCategories();
  const group = type => cats.filter(c => c.type === type);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Categories</h1>
        <p class="page-sub">${cats.length} categories</p>
      </div>
      <button class="btn btn-primary" id="add-cat-btn">＋ Add category</button>
    </div>

    <div class="two-col-page">
      <div>
        <h2 class="section-title">Expense</h2>
        <div class="cat-list" id="cat-expense">${catCards(group('expense'))}</div>
      </div>
      <div>
        <h2 class="section-title">Income</h2>
        <div class="cat-list" id="cat-income">${catCards(group('income'))}</div>
      </div>
    </div>`;

  root.querySelector('#add-cat-btn').addEventListener('click', () => openForm(state, data, null));
  wireCards(root);
}

function catCards(list) {
  if (!list.length) return `<div class="empty-state"><div class="empty-icon">🏷️</div><p>No categories.</p></div>`;
  return list.map(c => {
    const inUse = categoryUsageCount(c.id);
    return `
      <div class="cat-card" data-id="${c.id}">
        <span class="cat-swatch" style="background:${c.color}22;color:${c.color}">${c.icon}</span>
        <div class="cat-name"><strong>${escapeHTML(c.name)}</strong><span class="muted-sm">${inUse ? inUse + ' used' : 'unused'}</span></div>
        ${c.builtin ? '<span class="tag">default</span>' : ''}
        <div class="cat-actions">
          <button class="icon-btn" data-edit title="Edit">✎</button>
          <button class="icon-btn danger" data-del title="Delete">🗑</button>
        </div>
      </div>`;
  }).join('');
}

function wireCards(root) {
  root.querySelectorAll('.cat-card').forEach(card => {
    card.querySelector('[data-edit]').addEventListener('click', () => openForm(null, null, card.dataset.id, true));
    card.querySelector('[data-del]').addEventListener('click', () => doDelete(root, card.dataset.id));
  });
}

async function doDelete(root, id) {
  const cats = getCategories();
  const c = cats.find(x => x.id === id);
  const inUse = categoryUsageCount(id);
  if (inUse > 0) {
    // Force reassignment to another same-type category.
    const others = cats.filter(x => x.type === c.type && x.id !== id);
    if (!others.length) { toast('Add another category first so transactions can be reassigned.', 'error'); return; }
    const body = `
      <p>“${escapeHTML(c.name)}” is used by <strong>${inUse}</strong> transaction(s). Choose where to move them:</p>
      <select id="reassign-select" class="input sel">${others.map(o => `<option value="${o.id}">${escapeHTML(o.name)}</option>`).join('')}</select>`;
    const m = openModal('Reassign category', body, {
      footer: `<button class="btn btn-ghost" data-x>Cancel</button><button class="btn btn-danger" data-ok>Reassign & delete</button>`,
    });
    m.querySelector('[data-x]').addEventListener('click', closeModal);
    m.querySelector('[data-ok]').addEventListener('click', () => {
      const target = m.querySelector('#reassign-select').value;
      try {
        deleteCategory(id, target);
        toast('Category deleted & reassigned', 'success');
        closeModal();
        renderCategories(null, null);
      } catch (e) { toast(e.message, 'error'); }
    });
    return;
  }
  const ok = await confirmDialog('Delete category?', `“${c.name}” will be permanently removed.`, 'Delete');
  if (!ok) return;
  deleteCategory(id);
  toast('Category deleted', 'success');
  renderCategories(null, null);
}

function openForm(state, data, id, refresh) {
  const cats = getCategories();
  const existing = getCategories().find(c => c.id === id) || null;
  const type = existing ? existing.type : 'expense';

  const body = `
    <form id="cat-form" class="form-grid">
      <input type="text" name="name" class="input" placeholder="Category name" value="${existing ? escapeHTML(existing.name) : ''}" required>
      <div class="type-toggle">
        <button type="button" class="${type === 'expense' ? 'active exp' : ''}" data-t="expense">Expense</button>
        <button type="button" class="${type === 'income' ? 'active inc' : ''}" data-t="income">Income</button>
      </div>
      <div>
        <label class="field-label">Icon</label>
        <div class="emoji-grid" id="emoji-grid">
          ${EMOJI_CHOICES.map(e => `<button type="button" class="emoji-opt ${existing && existing.icon === e ? 'sel' : ''}" data-e="${e}">${e}</button>`).join('')}
        </div>
      </div>
      <div>
        <label class="field-label">Color</label>
        <div class="color-grid" id="color-grid">
          ${COLORS.map(col => `<button type="button" class="color-opt ${existing && existing.color === col ? 'sel' : ''}" data-c="${col}" style="background:${col}"></button>`).join('')}
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="cat-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save' : 'Add category'}</button>
      </div>
    </form>`;

  const m = openModal(existing ? 'Edit category' : 'Add category', body);
  const form = m.querySelector('#cat-form');
  let selIcon = existing ? existing.icon : '🏷️';
  let selColor = existing ? existing.color : COLORS[0];
  let selType = type;

  m.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
    m.querySelectorAll('[data-t]').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); selType = b.dataset.t;
  }));
  m.querySelectorAll('.emoji-opt').forEach(b => b.addEventListener('click', () => {
    m.querySelectorAll('.emoji-opt').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); selIcon = b.dataset.e;
  }));
  m.querySelectorAll('.color-opt').forEach(b => b.addEventListener('click', () => {
    m.querySelectorAll('.color-opt').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); selColor = b.dataset.c;
  }));

  m.querySelector('#cat-cancel').addEventListener('click', closeModal);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const payload = { name: form.name.value, type: selType, icon: selIcon, color: selColor };
    try {
      if (existing) updateCategory(id, payload); else addCategory(payload);
      toast(existing ? 'Category updated' : 'Category added', 'success');
      closeModal();
      renderCategories(null, null);
    } catch (err) { toast(err.message, 'error'); }
  });
}
