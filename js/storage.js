/**
 * storage.js
 * All persistence for the app lives here. Each entity type gets its own
 * LocalStorage key so the data is structured and easy to reason about:
 *
 *   metra:transactions   -> array of Transaction
 *   metra:accounts       -> array of Account
 *   metra:categories     -> array of Category
 *   metra:budgets        -> { monthly: number|null, categories: [{id, categoryId, amount}] }
 *   metra:settings       -> Settings object
 *
 * Transaction = { id, title, amount, type, categoryId, accountId, date, method, note }
 * Account     = { id, name, type, icon, openingBalance }
 * Category    = { id, name, type, icon, color, builtin }
 *
 * The account "balance" is always derived from transactions (opening balance +
 * the sum of that account's transactions) so edits/deletes stay consistent
 * with the dashboard. We never store a balance that could drift.
 */

import { uid } from './utils.js';

const KEYS = {
  transactions: 'metra:transactions',
  accounts: 'metra:accounts',
  categories: 'metra:categories',
  budgets: 'metra:budgets',
  settings: 'metra:settings',
};

// ---- Generic safe read/write ----------------------------------------------
function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null ? fallback : parsed;
  } catch (e) {
    // Corrupted JSON — recover gracefully by returning the fallback.
    console.warn(`storage: failed to parse ${key}`, e);
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('storage: failed to write', e);
    throw e;
  }
}

// ---- Seed data ------------------------------------------------------------
function defaultCategories() {
  const expense = [
    ['Food & Dining', '🍔', '#e0637c'],
    ['Transportation', '🚌', '#3b9fb8'],
    ['Shopping', '🛍️', '#9b7bdc'],
    ['Entertainment', '🎬', '#e0a13a'],
    ['Education', '📚', '#4a90d9'],
    ['Healthcare', '🩺', '#4fae8a'],
    ['Bills & Utilities', '💡', '#7c879a'],
    ['Travel', '✈️', '#d97b6a'],
    ['Others', '📦', '#98a1ad'],
  ];
  const income = [
    ['Salary', '💼', '#3fae7a'],
    ['Freelancing', '🧑‍💻', '#5b8def'],
    ['Business', '🏪', '#c77dff'],
    ['Investments', '📈', '#f0a44a'],
    ['Other Income', '🎁', '#8fbf8f'],
  ];
  const cats = [];
  expense.forEach(([name, icon, color]) =>
    cats.push({ id: uid('cat'), name, type: 'expense', icon, color, builtin: true }));
  income.forEach(([name, icon, color]) =>
    cats.push({ id: uid('cat'), name, type: 'income', icon, color, builtin: true }));
  return cats;
}

function defaultAccounts() {
  return [
    { id: uid('acc'), name: 'Cash', type: 'cash', icon: '💵', openingBalance: 0 },
    { id: uid('acc'), name: 'Bank Account', type: 'bank', icon: '🏦', openingBalance: 0 },
  ];
}

function defaultBudgets() {
  return { monthly: null, categories: [] };
}

function defaultSettings() {
  return {
    currency: 'INR',
    theme: 'light',
    dateFormat: 'YYYY-MM-DD',
    defaultRange: 'month', // dashboard default date range
    profile: { name: '', email: '' },
  };
}

// Make sure every store exists and is valid. Runs once on boot.
export function initStorage() {
  if (!Array.isArray(read(KEYS.categories, null))) write(KEYS.categories, defaultCategories());
  if (!Array.isArray(read(KEYS.accounts, null))) write(KEYS.accounts, defaultAccounts());
  if (!Array.isArray(read(KEYS.transactions, null))) write(KEYS.transactions, []);
  if (!read(KEYS.budgets, null)) write(KEYS.budgets, defaultBudgets());
  if (!read(KEYS.settings, null)) write(KEYS.settings, defaultSettings());
}

// ---- Settings -------------------------------------------------------------
export function getSettings() {
  return Object.assign(defaultSettings(), read(KEYS.settings, defaultSettings()));
}
export function saveSettings(settings) {
  write(KEYS.settings, settings);
}

// ---- Transactions ---------------------------------------------------------
export function getTransactions() {
  return read(KEYS.transactions, []);
}
export function saveTransactions(list) {
  write(KEYS.transactions, list);
}

// Validate a transaction before it touches storage.
export function validTransaction(t) {
  return (
    t &&
    typeof t.title === 'string' && t.title.trim() !== '' &&
    Number.isFinite(Number(t.amount)) && Number(t.amount) > 0 &&
    (t.type === 'income' || t.type === 'expense') &&
    typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
  );
}

export function addTransaction(data) {
  const t = {
    id: uid('txn'),
    title: data.title.trim(),
    amount: Math.round(Number(data.amount) * 100) / 100,
    type: data.type,
    categoryId: data.categoryId || null,
    accountId: data.accountId || null,
    date: data.date,
    method: data.method || '',
    note: (data.note || '').trim(),
    createdAt: new Date().toISOString(),
  };
  if (!validTransaction(t)) throw new Error('Invalid transaction data');
  const all = getTransactions();
  all.push(t);
  saveTransactions(all);
  return t;
}

export function updateTransaction(id, data) {
  const all = getTransactions();
  const idx = all.findIndex(t => t.id === id);
  if (idx === -1) throw new Error('Transaction not found');
  const merged = { ...all[idx], ...data };
  if (!validTransaction(merged)) throw new Error('Invalid transaction data');
  all[idx] = merged;
  saveTransactions(all);
  return merged;
}

export function deleteTransaction(id) {
  const all = getTransactions();
  saveTransactions(all.filter(t => t.id !== id));
}

// ---- Accounts -------------------------------------------------------------
export function getAccounts() {
  return read(KEYS.accounts, []);
}
export function saveAccounts(list) {
  write(KEYS.accounts, list);
}

export function addAccount(data) {
  if (!data.name || !data.name.trim()) throw new Error('Account name required');
  const all = getAccounts();
  const acc = {
    id: uid('acc'),
    name: data.name.trim(),
    type: data.type || 'cash',
    icon: data.icon || '🏦',
    openingBalance: Number(data.openingBalance) || 0,
  };
  all.push(acc);
  saveAccounts(all);
  return acc;
}

export function updateAccount(id, data) {
  const all = getAccounts();
  const idx = all.findIndex(a => a.id === id);
  if (idx === -1) throw new Error('Account not found');
  if (!data.name || !data.name.trim()) throw new Error('Account name required');
  all[idx] = { ...all[idx], ...data, name: data.name.trim() };
  saveAccounts(all);
  return all[idx];
}

export function deleteAccount(id) {
  saveAccounts(getAccounts().filter(a => a.id !== id));
}

// ---- Categories -----------------------------------------------------------
export function getCategories() {
  return read(KEYS.categories, []);
}
export function saveCategories(list) {
  write(KEYS.categories, list);
}

export function addCategory(data) {
  if (!data.name || !data.name.trim()) throw new Error('Category name required');
  const all = getCategories();
  const cat = {
    id: uid('cat'),
    name: data.name.trim(),
    type: data.type || 'expense',
    icon: data.icon || '🏷️',
    color: data.color || '#7c879a',
    builtin: false,
  };
  all.push(cat);
  saveCategories(all);
  return cat;
}

export function updateCategory(id, data) {
  const all = getCategories();
  const idx = all.findIndex(c => c.id === id);
  if (idx === -1) throw new Error('Category not found');
  if (data.name && !data.name.trim()) throw new Error('Category name required');
  all[idx] = { ...all[idx], ...data, name: (data.name || all[idx].name).trim() };
  saveCategories(all);
  return all[idx];
}

// Only used categories (ones with transactions) block deletion.
export function categoryUsageCount(categoryId) {
  return getTransactions().filter(t => t.categoryId === categoryId).length;
}

// Deleting a category that is in use requires reassigning its transactions
// to a target category. `reassignTo` is the category id to move them to.
export function deleteCategory(id, reassignTo = null) {
  const txns = getTransactions();
  const inUse = txns.filter(t => t.categoryId === id).length;
  if (inUse > 0 && !reassignTo) throw new Error('Category is in use and must be reassigned first');
  if (inUse > 0) {
    txns.forEach(t => { if (t.categoryId === id) t.categoryId = reassignTo; });
    saveTransactions(txns);
  }
  saveCategories(getCategories().filter(c => c.id !== id));
}

// ---- Budgets --------------------------------------------------------------
export function getBudgets() {
  return read(KEYS.budgets, defaultBudgets());
}
export function setMonthlyBudget(amount) {
  const b = getBudgets();
  b.monthly = amount == null ? null : Number(amount) || 0;
  write(KEYS.budgets, b);
}
export function setCategoryBudget(categoryId, amount) {
  const b = getBudgets();
  b.categories = b.categories.filter(c => c.categoryId !== categoryId);
  if (amount != null && Number(amount) > 0) {
    b.categories.push({ id: uid('bud'), categoryId, amount: Number(amount) });
  }
  write(KEYS.budgets, b);
}
export function removeCategoryBudget(categoryId) {
  const b = getBudgets();
  b.categories = b.categories.filter(c => c.categoryId !== categoryId);
  write(KEYS.budgets, b);
}

// ---- Derived helpers ------------------------------------------------------

// Current balance of an account = opening balance + sum of its transactions.
export function accountBalance(accountId) {
  const acc = getAccounts().find(a => a.id === accountId);
  const opening = acc ? Number(acc.openingBalance) || 0 : 0;
  const txns = getTransactions().filter(t => t.accountId === accountId);
  const net = txns.reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
  return opening + net;
}

// Net worth = every account's current balance.
export function totalBalance() {
  return getAccounts().reduce((sum, a) => sum + accountBalance(a.id), 0);
}

// ---- Bulk operations ------------------------------------------------------
// Replace an entire transactions list (used by CSV import), validating each row.
export function importTransactions(rows) {
  const all = getTransactions();
  for (const r of rows) {
    if (!validTransaction(r)) throw new Error(`Invalid row: ${r.title}`);
    r.id = uid('txn');
    all.push(r);
  }
  saveTransactions(all);
  return all.length;
}

// Clear everything but keep the default settings shape.
export function clearAllData() {
  write(KEYS.transactions, []);
  write(KEYS.accounts, defaultAccounts());
  write(KEYS.categories, defaultCategories());
  write(KEYS.budgets, defaultBudgets());
  // settings intentionally preserved so theme/currency persist.
}

export function getFullBackup() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    transactions: getTransactions(),
    accounts: getAccounts(),
    categories: getCategories(),
    budgets: getBudgets(),
  };
}
