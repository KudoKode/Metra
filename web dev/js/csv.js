/**
 * csv.js
 * Import / export of transaction data as CSV.
 *
 * Export writes a stable, documented column set so the app can read its own
 * files back:
 *   title,amount,type,date,category,account,method,note
 *
 * Import is intentionally forgiving: it matches required columns by name
 * (case-insensitive), validates amounts/dates, and lets the user preview before
 * anything is written. Duplicates (same title+amount+date) are flagged so they
 * can be skipped.
 */

import { getTransactions, getCategories, getAccounts, importTransactions } from './storage.js';
import { todayISO } from './utils.js';

const REQUIRED = ['title', 'amount', 'type', 'date'];
const OPTIONAL = ['category', 'account', 'method', 'note'];
const ALL_COLUMNS = [...REQUIRED, ...OPTIONAL];

// ---- Export ----------------------------------------------------------------
export function transactionsToCSV(transactions, categories, accounts) {
  const catName = id => (categories.find(c => c.id === id) || {}).name || '';
  const accName = id => (accounts.find(a => a.id === id) || {}).name || '';
  const lines = [ALL_COLUMNS.join(',')];
  for (const t of transactions) {
    lines.push([
      t.title,
      t.amount,
      t.type,
      t.date,
      catName(t.categoryId),
      accName(t.accountId),
      t.method || '',
      t.note || '',
    ].map(quoteIfNeeded).join(','));
  }
  return lines.join('\n');
}

function quoteIfNeeded(v) {
  const s = String(v == null ? '' : v);
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function downloadFile(text, filename, mime = 'text/plain') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadCSV(text, filename) {
  // Prefix a BOM so Excel opens the file as UTF-8.
  downloadFile('﻿' + text, filename, 'text/csv;charset=utf-8;');
}

// ---- Import parsing ---------------------------------------------------------
// Minimal RFC-4180-ish parser: handles quoted fields, commas, and newlines.
export function parseCSV(text) {
  text = text.replace(/^﻿/, ''); // strip BOM
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c === '\r') { /* skip */ }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(x => x !== ''));
}

/**
 * Parse a CSV string into a list of draft transaction objects + validation notes.
 * Returns { drafts, errors } where each draft is a validTransaction-ready object
 * with a `duplicate` flag.
 */
export function buildImportDrafts(csvText) {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return { drafts: [], errors: ['File must contain a header row and at least one data row.'] };

  const header = rows[0].map(h => h.trim().toLowerCase());
  const missing = REQUIRED.filter(col => !header.includes(col));
  if (missing.length) {
    return { drafts: [], errors: [`Missing required column(s): ${missing.join(', ')}.`] };
  }

  const txns = getTransactions();
  const cats = getCategories();
  const accts = getAccounts();
  const seen = new Set(txns.map(t => dupKey(t)));

  const drafts = [];
  const errors = [];
  rows.slice(1).forEach((r, i) => {
    const obj = {};
    header.forEach((h, idx) => { obj[h] = (r[idx] || '').trim(); });

    const amount = parseFloat(obj.amount);
    if (!obj.title) return (errors.push(`Row ${i + 2}: missing title.`));
    if (!(amount > 0)) return (errors.push(`Row ${i + 2}: invalid amount "${obj.amount}".`));
    const type = (obj.type || '').toLowerCase();
    if (type !== 'income' && type !== 'expense') return (errors.push(`Row ${i + 2}: type must be "income" or "expense".`));
    const date = normalizeDate(obj.date);
    if (!date) return (errors.push(`Row ${i + 2}: invalid date "${obj.date}".`));

    // Map category / account names back to ids (fall back to null).
    obj.categoryId = matchId(cats, obj.category, 'name');
    obj.accountId = matchId(accts, obj.account, 'name');

    const draft = {
      title: obj.title, amount, type,
      categoryId: obj.categoryId, accountId: obj.accountId,
      date, method: obj.method || '', note: obj.note || '',
    };
    const key = dupKey(draft);
    draft.duplicate = seen.has(key);
    seen.add(key);
    drafts.push(draft);
  });

  return { drafts, errors };
}

function dupKey(t) {
  return [t.title, t.amount, t.date, t.type].join('|');
}

function matchId(list, name, field) {
  if (!name) return null;
  const found = list.find(x => x[field].toLowerCase() === name.toLowerCase());
  return found ? found.id : null;
}

// Accept ISO or DD/MM/YYYY; default to today when blank.
function normalizeDate(raw) {
  if (!raw) return todayISO();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(raw);
  if (!isNaN(d)) return d.toISOString().slice(0, 10);
  return null;
}

// Actually persist drafts, optionally skipping duplicates.
export function commitImport(drafts, skipDuplicates = true) {
  const rows = drafts
    .filter(d => !(skipDuplicates && d.duplicate))
    .map(({ duplicate, ...t }) => t);
  return importTransactions(rows);
}
