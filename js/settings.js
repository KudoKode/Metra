/**
 * settings.js
 * App preferences (currency, theme, date format, default range, profile) plus
 * data management: CSV export, CSV import (with preview), JSON backup, and a
 * guarded "clear all data" action.
 */

import { getSettings, saveSettings, getFullBackup, getTransactions, clearAllData } from './storage.js';
import { transactionsToCSV, downloadCSV, downloadFile, buildImportDrafts, commitImport } from './csv.js';
import { getAccounts, getCategories } from './storage.js';
import { setCurrency, todayISO, escapeHTML } from './utils.js';
import { openModal, closeModal, confirmDialog, toast } from './ui.js';

export function renderSettings(state, data) {
  const root = document.getElementById('view-root');
  const s = getSettings();

  root.innerHTML = `
    <div class="page-head">
      <div><h1 class="page-title">Settings</h1><p class="page-sub">Personalize Metra and manage your data</p></div>
    </div>

    <div class="settings-grid">
      <section class="card settings-block">
        <h2 class="section-title">Profile</h2>
        <div class="form-grid">
          <label class="field-label">Name<input type="text" id="set-name" class="input" value="${escapeAttr(s.profile.name)}" placeholder="Your name"></label>
          <label class="field-label">Email<input type="email" id="set-email" class="input" value="${escapeAttr(s.profile.email)}" placeholder="you@example.com"></label>
          <button class="btn btn-primary" id="save-profile">Save profile</button>
        </div>
      </section>

      <section class="card settings-block">
        <h2 class="section-title">Preferences</h2>
        <div class="form-grid">
          <label class="field-label">Currency
            <select id="set-currency" class="input sel">
              ${['INR','USD','EUR','GBP','JPY','AUD'].map(c => `<option value="${c}" ${s.currency === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </label>
          <label class="field-label">Theme
            <select id="set-theme" class="input sel">
              <option value="light" ${s.theme === 'light' ? 'selected' : ''}>Light</option>
              <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Dark</option>
            </select>
          </label>
          <label class="field-label">Date format
            <select id="set-date" class="input sel">
              ${['YYYY-MM-DD','DD/MM/YYYY','DD MMM YYYY'].map(f => `<option value="${f}" ${s.dateFormat === f ? 'selected' : ''}>${f}</option>`).join('')}
            </select>
          </label>
          <label class="field-label">Default dashboard range
            <select id="set-range" class="input sel">
              ${['week','month','lastMonth','year','all'].map(r => `<option value="${r}" ${s.defaultRange === r ? 'selected' : ''}>{week:'This week',month:'This month',lastMonth:'Last month',year:'This year',all:'All time'}[r]</option>`).join('')}
            </select>
          </label>
          <button class="btn btn-primary" id="save-prefs">Save preferences</button>
        </div>
      </section>

      <section class="card settings-block">
        <h2 class="section-title">Data</h2>
        <p class="muted-sm">Export your data as CSV for spreadsheets, or download a full JSON backup. Data is stored only in this browser.</p>
        <div class="btn-row">
          <button class="btn" id="export-csv">⬇ Export CSV</button>
          <button class="btn" id="import-csv">⬆ Import CSV</button>
          <button class="btn" id="export-json">⬇ Backup JSON</button>
          <button class="btn" id="import-json">⬆ Restore JSON</button>
        </div>
      </section>

      <section class="card settings-block danger-zone">
        <h2 class="section-title">Danger zone</h2>
        <p class="muted-sm">Permanently remove all transactions, accounts and budgets from this browser. Settings are kept.</p>
        <button class="btn btn-danger" id="clear-data">Clear all data</button>
      </section>
    </div>`;

  // ---- Prefs ---------------------------------------------------------------
  root.querySelector('#save-prefs').addEventListener('click', () => {
    s.currency = root.querySelector('#set-currency').value;
    s.theme = root.querySelector('#set-theme').value;
    s.dateFormat = root.querySelector('#set-date').value;
    s.defaultRange = root.querySelector('#set-range').value;
    saveSettings(s);
    setCurrency(s.currency);
    applyTheme(s.theme);
    toast('Preferences saved', 'success');
  });
  root.querySelector('#save-profile').addEventListener('click', () => {
    s.profile.name = root.querySelector('#set-name').value;
    s.profile.email = root.querySelector('#set-email').value;
    saveSettings(s);
    toast('Profile saved', 'success');
  });

  // ---- Data ----------------------------------------------------------------
  root.querySelector('#export-csv').addEventListener('click', () => {
    const txns = getTransactions();
    if (!txns.length) return toast('Nothing to export yet.', 'warning');
    const csv = transactionsToCSV(txns, getCategories(), getAccounts());
    downloadCSV(csv, `metra-transactions-${todayISO()}.csv`);
    toast('CSV downloaded', 'success');
  });

  root.querySelector('#export-json').addEventListener('click', () => {
    const backup = getFullBackup();
    downloadFile(JSON.stringify(backup, null, 2), `metra-backup-${todayISO()}.json`, 'application/json');
    toast('Backup downloaded', 'success');
  });

  root.querySelector('#import-csv').addEventListener('click', () => openCsvImport(state, data, root));

  root.querySelector('#import-json').addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files[0]; if (!file) return;
      try {
        const text = await file.text();
        const data2 = JSON.parse(text);
        if (!Array.isArray(data2.transactions)) throw new Error('Invalid backup file.');
        const ok = await confirmDialog('Restore backup?', 'This replaces all current transactions, accounts, categories and budgets.', 'Restore');
        if (!ok) return;
        localStorage.setItem('metra:transactions', JSON.stringify(data2.transactions));
        localStorage.setItem('metra:accounts', JSON.stringify(data2.accounts || []));
        localStorage.setItem('metra:categories', JSON.stringify(data2.categories || []));
        localStorage.setItem('metra:budgets', JSON.stringify(data2.budgets || { monthly: null, categories: [] }));
        toast('Backup restored', 'success');
        rerenderFromSettings(state, data, root);
      } catch (e) { toast('Could not restore: ' + e.message, 'error'); }
    };
    input.click();
  });

  root.querySelector('#clear-data').addEventListener('click', async () => {
    const ok = await confirmDialog('Clear all data?', 'All transactions, accounts, categories and budgets will be permanently deleted. Consider exporting a CSV first.', 'Clear everything');
    if (!ok) return;
    clearAllData();
    toast('All data cleared', 'success');
    rerenderFromSettings(state, data, root);
  });
}

// ---- CSV import with preview ----------------------------------------------
async function openCsvImport(state, data, root) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.csv,text/csv';
  input.onchange = async () => {
    const file = input.files[0]; if (!file) return;
    const text = await file.text();
    const { drafts, errors } = buildImportDrafts(text);
    if (!drafts.length && !errors.length) return toast('No valid rows found.', 'warning');

    const dupCount = drafts.filter(d => d.duplicate).length;
    const previewRows = drafts.slice(0, 12).map(d =>
      `<tr class="${d.duplicate ? 'dup' : ''}"><td>${escapeHTML(d.title)}</td><td>${d.type}</td><td>${d.date}</td><td class="r">${Number(d.amount).toLocaleString()}</td><td>${d.duplicate ? 'duplicate' : 'new'}</td></tr>`).join('');

    const body = `
      ${errors.length ? `<div class="alert warn">⚠ ${errors.length} row(s) skipped: <ul class="err-list">${errors.slice(0, 8).map(e => `<li>${escapeHTML(e)}</li>`).join('')}</ul></div>` : ''}
      <p>${drafts.length} valid row(s) will be imported${dupCount ? ` — ${dupCount} look like duplicates` : ''}.</p>
      <div class="preview-box">
        <table class="preview-table"><thead><tr><th>Title</th><th>Type</th><th>Date</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody>${previewRows}</tbody></table>
      </div>
      <label class="check-row"><input type="checkbox" id="skip-dups" checked> Skip rows that look like duplicates</label>`;

    const m = openModal('Import preview', body, {
      footer: `<button class="btn btn-ghost" data-x>Cancel</button><button class="btn btn-primary" data-import>Import</button>`,
    });
    m.querySelector('[data-x]').addEventListener('click', closeModal);
    m.querySelector('[data-import]').addEventListener('click', () => {
      const skip = m.querySelector('#skip-dups').checked;
      try {
        const n = commitImport(drafts, skip);
        toast(`Imported ${n - (skip ? dupCount : 0)} transaction(s)${errors.length ? `, skipped ${errors.length} invalid` : ''}`, 'success');
        closeModal();
        rerenderFromSettings(state, data, root);
      } catch (e) { toast(e.message, 'error'); }
    });
  };
  input.click();
}

function rerenderFromSettings(state, data, root) {
  import('./app.js').then(app => { app.refreshData(); app.renderCurrentPage(); });
}

// ---- Theme (also used by the header toggle) --------------------------------
export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
}

function escapeAttr(s) { return escapeHTML(s); }
