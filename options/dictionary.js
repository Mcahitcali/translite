import { getDictionary, toggleStarDictionaryEntry, deleteDictionaryEntry, clearDictionary, importDictionary, updateDictionaryEntry } from '../utils/storage.js';

const totalEntriesEl = document.getElementById('dictTotalEntries');
const totalLookupsEl = document.getElementById('dictTotalLookups');
const starredCountEl = document.getElementById('dictStarredCount');
const dueCountEl = document.getElementById('dictDueCount');

const searchInput = document.getElementById('dictSearch');
const langFilterSelect = document.getElementById('dictLangFilter');
const starredOnlyCheckbox = document.getElementById('dictStarredOnly');
const sortBySelect = document.getElementById('dictSortBy');
const listEl = document.getElementById('dictList');

const topToEl = document.getElementById('dictTopToLangs');
const topFromEl = document.getElementById('dictTopFromLangs');
const topWordsEl = document.getElementById('dictTopWords');

const exportBtn = document.getElementById('dictExportBtn');
const importBtn = document.getElementById('dictImportBtn');
const importInput = document.getElementById('dictImportInput');
const clearBtn = document.getElementById('dictClearBtn');

const fcStartBtn = document.getElementById('fcStartBtn');
const fcContainer = document.getElementById('fcContainer');
const fcPrompt = document.getElementById('fcPrompt');
const fcAnswer = document.getElementById('fcAnswer');
const fcRevealBtn = document.getElementById('fcRevealBtn');
const fcCorrectBtn = document.getElementById('fcCorrectBtn');
const fcWrongBtn = document.getElementById('fcWrongBtn');
const fcProgress = document.getElementById('fcProgress');

let allEntries = [];
let searchValue = '';
let langFilter = 'all';
let starredOnly = false;
let sortBy = 'recent';

let fcQueue = [];
let fcIndex = 0;

function fmtRel(ms) {
  if (!ms) return '-';
  const diff = Date.now() - ms;
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  const date = new Date(ms);
  return date.toLocaleDateString();
}

function norm(v) {
  return (v || '').toString().normalize('NFC').toLowerCase();
}

function buildLangFilterOptions() {
  const toSet = new Set();
  const fromSet = new Set();
  for (const e of allEntries) {
    if (e.to) toSet.add(e.to);
    if (e.from) fromSet.add(e.from);
  }
  const opts = [{ value: 'all', label: 'All languages' }];
  [...toSet].sort().forEach((l) => opts.push({ value: `to:${l}`, label: `To: ${l}` }));
  [...fromSet].sort().forEach((l) => opts.push({ value: `from:${l}`, label: `From: ${l}` }));
  langFilterSelect.innerHTML = '';
  for (const o of opts) {
    const opt = document.createElement('option');
    opt.value = o.value;
    opt.textContent = o.label;
    langFilterSelect.appendChild(opt);
  }
  langFilterSelect.value = langFilter;
}

function getFilteredSorted() {
  const q = norm(searchValue);
  let rows = allEntries.slice();
  if (starredOnly) rows = rows.filter((e) => e.starred);
  if (langFilter.startsWith('to:')) {
    const lang = langFilter.slice(3);
    rows = rows.filter((e) => e.to === lang);
  } else if (langFilter.startsWith('from:')) {
    const lang = langFilter.slice(5);
    rows = rows.filter((e) => e.from === lang);
  }
  if (q) rows = rows.filter((e) => norm(e.text).includes(q) || norm(e.translation).includes(q));
  if (sortBy === 'recent') rows.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
  else if (sortBy === 'count') rows.sort((a, b) => (b.count || 0) - (a.count || 0));
  else if (sortBy === 'alpha') rows.sort((a, b) => norm(a.text).localeCompare(norm(b.text)));
  else if (sortBy === 'starred') rows.sort((a, b) => Number(b.starred) - Number(a.starred) || (b.lastSeen || 0) - (a.lastSeen || 0));
  return rows;
}

function renderOverview() {
  const total = allEntries.length;
  const lookups = allEntries.reduce((s, e) => s + (e.count || 0), 0);
  const starred = allEntries.filter((e) => e.starred).length;
  const now = Date.now();
  const due = allEntries.filter((e) => !e.srs || (e.srs.nextReviewAt || 0) <= now).length;
  totalEntriesEl.textContent = total.toLocaleString();
  totalLookupsEl.textContent = lookups.toLocaleString();
  starredCountEl.textContent = starred.toLocaleString();
  dueCountEl.textContent = due.toLocaleString();
}

function renderLangStats() {
  const toMap = new Map();
  const fromMap = new Map();
  for (const e of allEntries) {
    const cnt = e.count || 0;
    if (e.to) toMap.set(e.to, (toMap.get(e.to) || 0) + cnt);
    if (e.from) fromMap.set(e.from, (fromMap.get(e.from) || 0) + cnt);
  }
  const toTop = [...toMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const fromTop = [...fromMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  topToEl.innerHTML = toTop.map(([l, c]) => `<span class="chip">${l} — ${c}</span>`).join(' ');
  topFromEl.innerHTML = fromTop.map(([l, c]) => `<span class="chip">${l} — ${c}</span>`).join(' ');
}

function renderTopWords() {
  const top = allEntries
    .slice()
    .sort((a, b) => (b.count || 0) - (a.count || 0))
    .slice(0, 10)
    .map((e) => `<span class="chip">${escapeHtml(e.text)} — ${e.count || 0}</span>`)
    .join(' ');
  topWordsEl.innerHTML = top || '<div class="empty">No data yet.</div>';
}

function renderList() {
  const rows = getFilteredSorted();
  if (rows.length === 0) {
    listEl.innerHTML = '<div class="empty">No entries.</div>';
    return;
  }
  const html = rows.map((e) => {
    const star = e.starred ? '★' : '☆';
    const host = e.sourceHost || '';
    const meta = `${e.from || '-'} → ${e.to || '-'} · ${e.provider || '-'} · ${host || ''}`;
    const last = fmtRel(e.lastSeen);
    const count = e.count || 0;
    return `
      <div class="dict-item">
        <div class="dict-left">
          <div class="dict-text">${escapeHtml(e.text)}</div>
          <div class="dict-trans">${escapeHtml(e.translation || '')}</div>
          <div class="dict-meta">${escapeHtml(meta)} · ${count} · ${last}</div>
        </div>
        <div class="dict-right">
          <button class="icon-btn star-btn${e.starred ? ' active' : ''}" data-star-id="${e.id}">${star}</button>
          <button class="icon-btn del-btn" data-del-id="${e.id}">🗑️</button>
        </div>
      </div>
    `;
  }).join('');
  listEl.innerHTML = html;
}

function escapeHtml(s) {
  const str = (s || '').toString();
  return str.replace(/[&<>"']/g, (ch) =>
    ch === '&' ? '&amp;'
    : ch === '<' ? '&lt;'
    : ch === '>' ? '&gt;'
    : ch === '"' ? '&quot;'
    : '&#39;'
  );
}

async function reload() {
  const dict = await getDictionary();
  allEntries = Array.isArray(dict.entries) ? dict.entries : [];
  buildLangFilterOptions();
  renderOverview();
  renderLangStats();
  renderTopWords();
  renderList();
}

function pickFlashcards() {
  const now = Date.now();
  const due = allEntries.filter((e) => !e.srs || (e.srs.nextReviewAt || 0) <= now);
  due.sort((a, b) => (a.srs?.nextReviewAt || 0) - (b.srs?.nextReviewAt || 0));
  const starred = allEntries.filter((e) => e.starred && !due.find((d) => d.id === e.id));
  starred.sort((a, b) => (b.count || 0) - (a.count || 0));
  const pool = [...due, ...starred];
  const unique = [];
  const seen = new Set();
  for (const e of pool) {
    if (!seen.has(e.id)) {
      seen.add(e.id);
      unique.push(e);
    }
    if (unique.length >= 10) break;
  }
  return unique;
}

function renderFlashcard() {
  if (fcIndex >= fcQueue.length) {
    fcContainer.hidden = true;
    return;
  }
  const e = fcQueue[fcIndex];
  fcPrompt.textContent = e.text;
  fcAnswer.textContent = e.translation || '';
  fcAnswer.hidden = true;
  fcProgress.textContent = `${fcIndex + 1} / ${fcQueue.length}`;
}

function nextIntervalDays(streak) {
  const seq = [0, 1, 3, 7, 14, 30, 60, 120];
  return seq[Math.min(streak, seq.length - 1)];
}

async function gradeCard(correct) {
  const e = fcQueue[fcIndex];
  const now = Date.now();
  const srs = e.srs || { streak: 0, correct: 0, lastReviewedAt: 0, nextReviewAt: 0 };
  if (correct) {
    const streak = (srs.streak || 0) + 1;
    const days = nextIntervalDays(streak);
    const next = now + days * 86400000;
    const updated = { streak, correct: (srs.correct || 0) + 1, lastReviewedAt: now, nextReviewAt: next };
    await updateDictionaryEntry(e.id, { srs: updated });
  } else {
    const updated = { streak: 0, correct: srs.correct || 0, lastReviewedAt: now, nextReviewAt: now + 12 * 3600000 };
    await updateDictionaryEntry(e.id, { srs: updated });
  }
  fcIndex += 1;
  await reload();
  renderFlashcard();
}

listEl.addEventListener('click', async (e) => {
  const starBtn = e.target.closest('[data-star-id]');
  if (starBtn) {
    const id = starBtn.getAttribute('data-star-id');
    await toggleStarDictionaryEntry(id);
    await reload();
    return;
  }
  const delBtn = e.target.closest('[data-del-id]');
  if (delBtn) {
    const id = delBtn.getAttribute('data-del-id');
    if (confirm('Delete this entry?')) {
      await deleteDictionaryEntry(id);
      await reload();
    }
  }
});

searchInput.addEventListener('input', (e) => {
  searchValue = e.target.value || '';
  renderList();
});

langFilterSelect.addEventListener('change', (e) => {
  langFilter = e.target.value;
  renderList();
});

starredOnlyCheckbox.addEventListener('change', (e) => {
  starredOnly = e.target.checked;
  renderList();
});

sortBySelect.addEventListener('change', (e) => {
  sortBy = e.target.value;
  renderList();
});

exportBtn.addEventListener('click', async () => {
  const dict = await getDictionary();
  const blob = new Blob([JSON.stringify(dict, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const ts = new Date();
  const pad = (n) => n.toString().padStart(2, '0');
  const name = `translite-dictionary-${ts.getFullYear()}${pad(ts.getMonth() + 1)}${pad(ts.getDate())}.json`;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
});

importBtn.addEventListener('click', () => importInput.click());

importInput.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    await importDictionary(data, { merge: true });
    await reload();
  } catch (_) {}
  importInput.value = '';
});

clearBtn.addEventListener('click', async () => {
  if (confirm('Clear entire dictionary?')) {
    await clearDictionary();
    await reload();
  }
});

fcStartBtn.addEventListener('click', async () => {
  await reload();
  fcQueue = pickFlashcards();
  fcIndex = 0;
  if (fcQueue.length === 0) {
    alert('No cards due or starred.');
    return;
  }
  fcContainer.hidden = false;
  renderFlashcard();
});

fcRevealBtn.addEventListener('click', () => {
  fcAnswer.hidden = false;
});

fcCorrectBtn.addEventListener('click', () => gradeCard(true));
fcWrongBtn.addEventListener('click', () => gradeCard(false));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.translite_dictionary) reload();
});

reload();

(async () => {
  try {
    const stored = await chrome.storage.local.get(['translite_dictionary_autostart']);
    if (stored.translite_dictionary_autostart) {
      await chrome.storage.local.remove(['translite_dictionary_autostart']);
      await reload();
      fcQueue = pickFlashcards();
      fcIndex = 0;
      if (fcQueue.length > 0) {
        fcContainer.hidden = false;
        renderFlashcard();
      }
    }
  } catch (_) {}
})();
