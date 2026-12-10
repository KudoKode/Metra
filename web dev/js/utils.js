/**
 * utils.js
 * Small, dependency-free helpers shared across the app:
 * date math, currency formatting, and misc formatting.
 */

// ---- ID helper -------------------------------------------------------------
export function uid(prefix = 'id') {
  // Good enough for a LocalStorage prototype: time + random.
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---- Date helpers ----------------------------------------------------------
// All dates are stored as 'YYYY-MM-DD' (local, no timezone tricks) to keep the
// app simple and predictable for a second-year student.

export function todayISO() {
  return toISODate(new Date());
}

export function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISO(iso) {
  // Split manually so 'YYYY-MM-DD' never gets shifted by UTC.
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function startOfWeek(iso) {
  const d = parseISO(iso);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return toISODate(d);
}

export function startOfMonth(iso) {
  const d = parseISO(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function endOfMonth(iso) {
  const d = parseISO(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function startOfYear(iso) {
  return `${parseISO(iso).getFullYear()}-01-01`;
}

// Previous calendar month relative to a given month start.
export function previousMonthRange(iso) {
  const d = parseISO(iso);
  const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return { start: toISODate(prev), end: endOfMonth(toISODate(prev)) };
}

/**
 * Resolve the selected dashboard/period filter to a {start, end} ISO range.
 * Ranges: 'week' | 'month' | 'lastMonth' | 'year' | 'all'
 */
export function rangeForFilter(filter, refISO = todayISO()) {
  switch (filter) {
    case 'week':
      return { start: startOfWeek(refISO), end: refISO };
    case 'month':
      return { start: startOfMonth(refISO), end: refISO };
    case 'lastMonth': {
      const prev = parseISO(startOfMonth(refISO));
      prev.setDate(1);
      return { start: toISODate(prev), end: endOfMonth(toISODate(prev)) };
    }
    case 'year':
      return { start: startOfYear(refISO), end: refISO };
    case 'all':
    default:
      return { start: null, end: null };
  }
}

export const RANGE_LABELS = {
  week: 'This week',
  month: 'This month',
  lastMonth: 'Last month',
  year: 'This year',
  all: 'All time',
};

// ---- Number / currency -----------------------------------------------------
// Currency symbol + locale. Default is INR; settings can override.
let currencySymbol = '₹'; // ₹
let currencyCode = 'INR';

export function setCurrency(code) {
  currencyCode = code;
  // A small, safe map; fallback to the code itself as a prefix.
  const map = { INR: '₹', USD: '$', EUR: '€', GBP: '£', JPY: '¥', AUD: 'A$' };
  currencySymbol = map[code] || code + ' ';
}

// Format a number with thousands separators (Indian grouping for INR).
export function formatNumber(n) {
  const locale = currencyCode === 'INR' ? 'en-IN' : 'en-US';
  return Number(n || 0).toLocaleString(locale, { maximumFractionDigits: 2 });
}

export function formatMoney(n) {
  const val = Number(n || 0);
  const abs = Math.abs(val);
  const body = abs.toLocaleString(currencyCode === 'INR' ? 'en-IN' : 'en-US', {
    maximumFractionDigits: abs < 100 ? 2 : 0,
    minimumFractionDigits: 0,
  });
  return (val < 0 ? '−' : '') + currencySymbol + body;
}

// Format amount for signed income/expense display (with +/- sign).
export function formatSigned(type, n) {
  const s = formatMoney(Math.abs(n));
  return type === 'income' ? '+' + s : '−' + s;
}

// ---- General ---------------------------------------------------------------
export function escapeHTML(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

// Percent with 0 decimals, safe against divide-by-zero.
export function percent(part, whole) {
  if (!whole) return 0;
  return clamp(Math.round((part / whole) * 100), 0, 100);
}

// Human date display respecting a format preference ('YYYY-MM-DD' | 'DD/MM/YYYY' | 'DD MMM YYYY').
export function formatDate(iso, fmt = 'YYYY-MM-DD') {
  if (!iso) return '—';
  const d = parseISO(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  switch (fmt) {
    case 'DD/MM/YYYY': return `${dd}/${mm}/${yyyy}`;
    case 'DD MMM YYYY': return `${d.getDate()} ${months[d.getMonth()]} ${yyyy}`;
    default: return iso;
  }
}

export function monthLabel(iso) {
  const d = parseISO(iso);
  return d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
}

export function lastNMonths(n, refISO = todayISO()) {
  const out = [];
  const d = parseISO(refISO);
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(toISODate(m)); // first of each month
  }
  return out;
}
