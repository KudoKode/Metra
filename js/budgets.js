/**
 * budgets.js
 * Monthly + per-category budgets with progress bars and threshold alerts.
 * All spend figures are derived from the current calendar month's transactions.
 */

import { getBudgets, setMonthlyBudget, setCategoryBudget, removeCategoryBudget, getCategories } from './storage.js';
import { expenseByCategory } from './calculations.js';
import { startOfMonth, endOfMonth, todayISO, formatMoney, percent, escapeHTML } from './utils.js';
import { openModal, closeModal, toast } from './ui.js';

export function renderBudgets(state, data) {
  const root = document.getElementById('view-root');
  const budgets = getBudgets();
  const cats = getCategories().filter(c => c.type === 'expense');
  const now = todayISO();
  const start = startOfMonth(now), end = endOfMonth(now);
  const breakdown = expenseByCategory(start, end, cats);
  const totalSpent = breakdown.reduce((s, x) => s + x.amount, 0);

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Budgets</h1>
        <p class="page-sub">${new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</p>
      </div>
      <button class="btn btn-primary" id="add-cat-budget">＋ Category budget</button>
    </div>

    <div class="card" id="monthly-card"></div>
    <h2 class="section-title">Category budgets</h2>
    <div class="card" id="cat-budget-list"></div>`;

  // Monthly budget card
  const monthlyCard = root.querySelector('#monthly-card');
  if (budgets.monthly == null) {
    monthlyCard.innerHTML = `
      <div class="card-title between"><span>Monthly spending budget</span></div>
      <div class="inline-form">
        <input type="number" id="monthly-input" class="input" placeholder="Set a monthly budget" min="0">
        <button class="btn btn-primary" id="monthly-save">Set budget</button>
      </div>`;
    root.querySelector('#monthly-save').addEventListener('click', () => {
      const v = Number(root.querySelector('#monthly-input').value);
      if (!(v >= 0)) return toast('Enter a valid amount', 'error');
      setMonthlyBudget(v);
      toast('Monthly budget set', 'success');
      renderBudgets(state, data);
    });
  } else {
    const p = percent(totalSpent, budgets.monthly);
    const remaining = budgets.monthly - totalSpent;
    const status = p >= 100 ? 'over' : p >= 80 ? 'warn' : 'ok';
    monthlyCard.innerHTML = `
      <div class="card-title between"><span>Monthly spending budget</span><button class="link-btn" id="edit-monthly">Edit</button></div>
      <div class="budget-figure ${status}">
        <span class="big">${formatMoney(totalSpent)}</span>
        <span class="muted-sm">of ${formatMoney(budgets.monthly)}</span>
      </div>
      ${progressBar(p, status)}
      <div class="budget-foot between">
        <span class="${remaining < 0 ? 'neg' : 'pos'}">${remaining < 0 ? 'Over by ' + formatMoney(-remaining) : formatMoney(remaining) + ' left'}</span>
        <span class="muted-sm">${p}% used</span>
      </div>
      ${budgetAlerts(status, totalSpent, budgets.monthly)}`;
    root.querySelector('#edit-monthly').addEventListener('click', () => {
      const m = openModal('Edit monthly budget', `<input type="number" id="mb-edit" class="input" value="${budgets.monthly}" min="0">`, {
        footer: `<button class="btn btn-ghost" data-x>Cancel</button><button class="btn btn-primary" data-ok>Save</button>`,
      });
      m.querySelector('[data-x]').addEventListener('click', closeModal);
      m.querySelector('[data-ok]').addEventListener('click', () => {
        const v = Number(m.querySelector('#mb-edit').value);
        if (!(v >= 0)) return;
        setMonthlyBudget(v); toast('Budget updated', 'success'); closeModal(); renderBudgets(state, data);
      });
    });
  }

  // Category budget list
  const catList = root.querySelector('#cat-budget-list');
  const withBudget = cats.filter(c => budgets.categories.some(b => b.categoryId === c.id));
  if (!withBudget.length) {
    catList.innerHTML = `<div class="empty-state"><div class="empty-icon">🎯</div><p>No category budgets yet. Set one to track spending per category.</p></div>`;
  } else {
    catList.innerHTML = `<div class="budget-list">` + withBudget.map(c => {
      const b = budgets.categories.find(x => x.categoryId === c.id);
      const spent = breakdown.find(x => x.category && x.category.id === c.id)?.amount || 0;
      const p = percent(spent, b.amount);
      const status = p >= 100 ? 'over' : p >= 80 ? 'warn' : 'ok';
      const remaining = b.amount - spent;
      return `
        <div class="budget-row">
          <div class="budget-row-head between">
            <span class="budget-cat"><span class="cat-swatch sm" style="background:${c.color}22;color:${c.color}">${c.icon}</span> ${escapeHTML(c.name)}</span>
            <div class="row-actions">
              <button class="icon-btn" data-rm data-catid="${c.id}" title="Remove">🗑</button>
            </div>
          </div>
          ${progressBar(p, status)}
          <div class="budget-foot between">
            <span class="${remaining < 0 ? 'neg' : ''}">${formatMoney(spent)} / ${formatMoney(b.amount)}</span>
            <span class="muted-sm">${remaining < 0 ? 'over by ' + formatMoney(-remaining) : formatMoney(remaining) + ' left'}</span>
          </div>
          ${budgetAlerts(status, spent, b.amount)}`;
    }).join('') + `</div>`;

    catList.querySelectorAll('[data-rm]').forEach(btn => btn.addEventListener('click', () => {
      removeCategoryBudget(btn.dataset.catid);
      toast('Budget removed', 'success');
      renderBudgets(state, data);
    }));
  }

  root.querySelector('#add-cat-budget').addEventListener('click', () => openCategoryBudgetForm(state, data));
}

function progressBar(p, status) {
  const w = Math.min(100, p);
  return `<div class="progress"><div class="progress-fill ${status}" style="width:${w}%"></div></div>`;
}

function budgetAlerts(status, spent, budget) {
  if (status === 'over') return `<div class="alert over">⚠ Over budget by ${formatMoney(spent - budget)}</div>`;
  if (status === 'warn') return `<div class="alert warn">Approaching limit (${percent(spent, budget)}% used)</div>`;
  return '';
}

function openCategoryBudgetForm(state, data) {
  const cats = getCategories().filter(c => c.type === 'expense');
  const budgets = getBudgets();
  const body = `
    <form id="cb-form" class="form-grid">
      <select name="categoryId" class="input sel">
        ${cats.map(c => `<option value="${c.id}">${escapeHTML(c.name)}</option>`).join('')}
      </select>
      <input type="number" name="amount" class="input" placeholder="Monthly amount" min="0" required>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" id="cb-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Set budget</button>
      </div>
    </form>`;
  const m = openModal('Category budget', body);
  m.querySelector('#cb-cancel').addEventListener('click', closeModal);
  m.querySelector('#cb-form').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(m.querySelector('#cb-form'));
    const amount = Number(fd.get('amount'));
    if (!(amount > 0)) return toast('Enter a valid amount', 'error');
    setCategoryBudget(fd.get('categoryId'), amount);
    toast('Category budget set', 'success');
    closeModal();
    renderBudgets(state, data);
  });
}
