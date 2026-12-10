/**
 * calculations.js
 * Pure read-only functions that turn stored transactions into the numbers the
 * dashboard and analytics pages display. Keeping them separate means the views
 * never compute totals themselves — one place, easy to verify.
 */

import { getTransactions } from './storage.js';

// Filter transactions to a [start, end] inclusive range. null bounds = open.
function inRange(t, start, end) {
  if (start && t.date < start) return false;
  if (end && t.date > end) return false;
  return true;
}

function pick(transactions, start, end) {
  return transactions.filter(t => inRange(t, start, end));
}

function sumBy(list, type) {
  return list
    .filter(t => t.type === type)
    .reduce((s, t) => s + Number(t.amount), 0);
}

/**
 * Core summary for a date range. Returns absolute totals and, when a previous
 * period of equal length exists, that period's totals for comparison.
 */
export function summaryForRange(start, end) {
  const txns = getTransactions();
  const cur = pick(txns, start, end);
  const income = sumBy(cur, 'income');
  const expense = sumBy(cur, 'expense');

  // Previous period of the same length for comparison arrows.
  let prev = null;
  if (start && end) {
    const msPerDay = 86400000;
    const s = new Date(start + 'T00:00:00');
    const e = new Date(end + 'T00:00:00');
    const len = Math.round((e - s) / msPerDay) + 1;
    const pEnd = new Date(s);
    pEnd.setDate(s.getDate() - 1);
    const pStart = new Date(pEnd);
    pStart.setDate(pEnd.getDate() - (len - 1));
    const prevStart = pStart.toISOString().slice(0, 10);
    const prevEnd = pEnd.toISOString().slice(0, 10);
    const pTxns = pick(txns, prevStart, prevEnd);
    prev = {
      income: sumBy(pTxns, 'income'),
      expense: sumBy(pTxns, 'expense'),
      hasData: pTxns.length > 0,
    };
  }

  return { income, expense, balance: income - expense, prev };
}

// All-time totals (independent of any date filter).
export function allTimeSummary() {
  const txns = getTransactions();
  const income = sumBy(txns, 'income');
  const expense = sumBy(txns, 'expense');
  return { income, expense, balance: income - expense };
}

// Month-to-date savings for the current calendar month.
export function currentMonthSavings() {
  const ym = new Date().toISOString().slice(0, 7); // YYYY-MM
  const txns = getTransactions().filter(t => t.date.startsWith(ym));
  const income = sumBy(txns, 'income');
  const expense = sumBy(txns, 'expense');
  return { savings: income - expense, income, expense };
}

// Group expenses by category within a range -> [{category, amount}].
export function expenseByCategory(start, end, categories) {
  const txns = pick(getTransactions(), start, end).filter(t => t.type === 'expense');
  const map = {};
  for (const t of txns) {
    if (!t.categoryId) continue;
    map[t.categoryId] = (map[t.categoryId] || 0) + Number(t.amount);
  }
  return Object.entries(map)
    .map(([id, amount]) => ({ category: categories.find(c => c.id === id) || null, amount }))
    .filter(x => x.category)
    .sort((a, b) => b.amount - a.amount);
}

// Income & expense per month for a list of 'YYYY-MM-01' month keys.
export function monthlySeries(months, currencyIgnored) {
  const txns = getTransactions();
  const byMonth = {};
  for (const m of months) byMonth[m] = { income: 0, expense: 0 };
  for (const t of txns) {
    const key = t.date.slice(0, 7) + '-01';
    if (!(key in byMonth)) continue;
    if (t.type === 'income') byMonth[key].income += Number(t.amount);
    else byMonth[key].expense += Number(t.amount);
  }
  return months.map(m => byMonth[m]);
}

// Single transaction for details view.
export function getTransaction(id) {
  return getTransactions().find(t => t.id === id) || null;
}

// Recent transactions, newest first.
export function recentTransactions(n) {
  return getTransactions()
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, n);
}

// ---- Analytics aggregates -------------------------------------------------
export function topSpendingCategory(start, end, categories) {
  const breakdown = expenseByCategory(start, end, categories);
  return breakdown[0] || null;
}

export function averageDailySpending(start, end) {
  const txns = pick(getTransactions(), start, end).filter(t => t.type === 'expense');
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  const days = Math.max(1, Math.round((e - s) / 86400000) + 1);
  const total = txns.reduce((sum, t) => sum + Number(t.amount), 0);
  return { avg: total / days, days, count: txns.length };
}
