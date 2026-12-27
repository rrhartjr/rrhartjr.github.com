import {
  PUPPY_COLORS,
  SIZE_LIST,
  SIZE_PROFILES,
  growthFraction,
  kgToLb,
  lbToKg,
  normalizeSizeId,
  predictAdultWeight,
  predictWeightAtAge,
  resolveSizeSpec,
} from './breeds.js';

const STORAGE_KEY = 'rrhartjr.puppyTracker.v1';

// Default state starts with two ready-to-configure puppy profiles (no fake logs)
function createDefaultState() {
  return {
    version: 2,
    unit: 'lb',
    activePuppyId: 'pup-1',
    chartScope: 'all', // 'all' or a puppy id
    puppies: [
      {
        id: 'pup-1',
        name: 'Puppy 1',
        sizeId: 'large',
        sex: 'unknown',
        birthDate: '',
        color: PUPPY_COLORS[0].hex,
        customLabel: '',
        customSize: 'large',
        customMinKg: lbToKg(52),
        customMaxKg: lbToKg(88),
        entries: [],
      },
      {
        id: 'pup-2',
        name: 'Puppy 2',
        sizeId: 'medium',
        sex: 'unknown',
        birthDate: '',
        color: PUPPY_COLORS[1].hex,
        customLabel: '',
        customSize: 'medium',
        customMinKg: lbToKg(26),
        customMaxKg: lbToKg(54),
        entries: [],
      },
    ],
  };
}

let state = loadState();
let dialogSex = 'unknown';
let dialogColor = PUPPY_COLORS[0].hex;
let toastTimer = null;
let chartInteractionData = null;

// --- Storage & Migration ---
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.puppies)) return createDefaultState();
    return normalizeState(parsed);
  } catch {
    return createDefaultState();
  }
}

function normalizeState(raw) {
  const unit = raw.unit === 'kg' ? 'kg' : 'lb';
  const puppies = raw.puppies.map((p, i) => ({
    id: typeof p.id === 'string' && p.id ? p.id : `pup-${Date.now()}-${i}`,
    name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `Puppy ${i + 1}`,
    sizeId: normalizeSizeId(p.sizeId ?? p.breedId),
    sex: ['male', 'female', 'unknown'].includes(p.sex) ? p.sex : 'unknown',
    birthDate: typeof p.birthDate === 'string' ? p.birthDate : '',
    color: typeof p.color === 'string' && p.color ? p.color : PUPPY_COLORS[i % PUPPY_COLORS.length].hex,
    customLabel: typeof (p.customLabel ?? p.customBreedName) === 'string' ? (p.customLabel ?? p.customBreedName) : '',
    customSize: SIZE_PROFILES[p.customSize] ? p.customSize : 'medium',
    customMinKg: Number(p.customMinKg) > 0 ? Number(p.customMinKg) : lbToKg(26),
    customMaxKg: Number(p.customMaxKg) > 0 ? Number(p.customMaxKg) : lbToKg(54),
    entries: Array.isArray(p.entries)
      ? p.entries
          .filter((e) => e && typeof e.date === 'string' && Number(e.weightKg) > 0)
          .map((e, j) => ({
            id: typeof e.id === 'string' && e.id ? e.id : `entry-${Date.now()}-${i}-${j}`,
            date: e.date,
            weightKg: Number(e.weightKg),
            note: typeof e.note === 'string' ? e.note : '',
          }))
      : [],
  }));

  const activeExists = puppies.some((p) => p.id === raw.activePuppyId);
  const scopeOk = raw.chartScope === 'all' || puppies.some((p) => p.id === raw.chartScope);

  return {
    version: 2,
    unit,
    activePuppyId: activeExists ? raw.activePuppyId : puppies[0]?.id ?? null,
    chartScope: scopeOk ? raw.chartScope : 'all',
    puppies,
  };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    showToast('Could not save to browser storage.');
  }
}

// --- Date & Formatting Helpers ---
function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysISO(dateISO, deltaDays) {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function parseDateUTC(dateISO) {
  if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return null;
  const [y, m, d] = dateISO.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function ageWeeksBetween(birthISO, targetISO) {
  const b = parseDateUTC(birthISO);
  const t = parseDateUTC(targetISO);
  if (b === null || t === null) return null;
  return (t - b) / (1000 * 60 * 60 * 24 * 7);
}

function formatAgeWeeks(weeks) {
  if (!Number.isFinite(weeks) || weeks < 0) return '—';
  if (weeks < 16) {
    const whole = Math.floor(weeks);
    const days = Math.round((weeks - whole) * 7);
    if (days === 7) return `${whole + 1} wk`;
    return days > 0 ? `${whole} wk ${days} d` : `${whole} wk`;
  }
  if (weeks < 52) {
    return `${weeks.toFixed(weeks % 1 === 0 ? 0 : 1)} wk`;
  }
  const months = Math.round(weeks / 4.345);
  if (months < 24) return `${months} mo`;
  const years = (weeks / 52.14).toFixed(1).replace(/\.0$/, '');
  return `${years} yr`;
}

function formatAgeShort(weeks) {
  if (weeks >= 52 && Math.abs(weeks - 52) < 1) return '12 mo';
  if (Math.abs(weeks - 26) < 0.8) return '6 mo';
  if (Math.abs(weeks - 39) < 0.8) return '9 mo';
  if (Math.abs(weeks - 78) < 1.2) return '18 mo';
  if (Math.abs(weeks - 104) < 1.5) return '24 mo';
  return `${Math.round(weeks)} wk`;
}

function formatDateNice(dateISO) {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return dateISO;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function toDisplayUnit(kg) {
  return state.unit === 'kg' ? kg : kgToLb(kg);
}

function fromDisplayUnit(val) {
  return state.unit === 'kg' ? val : lbToKg(val);
}

function formatWeight(kg, includeUnit = true) {
  if (!Number.isFinite(kg)) return '—';
  const v = toDisplayUnit(kg);
  const rounded = v < 10 ? v.toFixed(1) : v < 100 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v).toString();
  return includeUnit ? `${rounded} ${state.unit}` : rounded;
}

function formatRange(lowKg, highKg) {
  const lo = toDisplayUnit(lowKg);
  const hi = toDisplayUnit(highKg);
  const fmt = (v) => (v < 10 ? v.toFixed(1) : Math.round(v).toString());
  if (fmt(lo) === fmt(hi)) return `${fmt(lo)} ${state.unit}`;
  return `${fmt(lo)}–${fmt(hi)} ${state.unit}`;
}

function getEntriesWithAge(puppy) {
  const sorted = [...puppy.entries].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((e) => ({
    ...e,
    ageWeeks: puppy.birthDate ? ageWeeksBetween(puppy.birthDate, e.date) : null,
  }));
}

function getPuppySummary(puppy) {
  const entriesWithAge = getEntriesWithAge(puppy);
  const prediction = predictAdultWeight(puppy, entriesWithAge);
  const latest = entriesWithAge[entriesWithAge.length - 1] || null;
  const prev = entriesWithAge.length >= 2 ? entriesWithAge[entriesWithAge.length - 2] : null;
  const currentAgeWeeks = puppy.birthDate ? ageWeeksBetween(puppy.birthDate, todayISO()) : null;

  let deltaKg = null;
  let deltaDays = null;
  if (latest && prev) {
    deltaKg = latest.weightKg - prev.weightKg;
    deltaDays = Math.round((parseDateUTC(latest.date) - parseDateUTC(prev.date)) / (1000 * 60 * 60 * 24));
  }

  return {
    puppy,
    entriesWithAge,
    prediction,
    latest,
    prev,
    deltaKg,
    deltaDays,
    currentAgeWeeks,
  };
}

function escapeHTML(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function generateId(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 2900);
}

// --- DOM Elements ---
const el = {
  unitLbBtn: document.getElementById('unit-lb-btn'),
  unitKgBtn: document.getElementById('unit-kg-btn'),
  dataMenuBtn: document.getElementById('data-menu-btn'),
  dataMenu: document.getElementById('data-menu'),
  loadSampleBtn: document.getElementById('load-sample-btn'),
  bannerSampleBtn: document.getElementById('banner-sample-btn'),
  starterSampleBanner: document.getElementById('starter-sample-banner'),
  exportJsonBtn: document.getElementById('export-json-btn'),
  exportCsvBtn: document.getElementById('export-csv-btn'),
  importJsonBtn: document.getElementById('import-json-btn'),
  importFileInput: document.getElementById('import-file-input'),
  clearDataBtn: document.getElementById('clear-data-btn'),

  addPuppyTopBtn: document.getElementById('add-puppy-top-btn'),
  puppyCards: document.getElementById('puppy-cards'),

  chartSubtitle: document.getElementById('chart-subtitle'),
  chartFilterBar: document.getElementById('chart-filter-bar'),
  chartStage: document.getElementById('chart-stage'),
  growthChart: document.getElementById('growth-chart'),
  chartTooltip: document.getElementById('chart-tooltip'),
  legendBandItem: document.getElementById('legend-band-item'),
  legendTodayItem: document.getElementById('legend-today-item'),

  quickLogForm: document.getElementById('quick-log-form'),
  logPuppySelect: document.getElementById('log-puppy-select'),
  logWeightInput: document.getElementById('log-weight-input'),
  logUnitSuffix: document.getElementById('log-unit-suffix'),
  logDateInput: document.getElementById('log-date-input'),
  logAgeHint: document.getElementById('log-age-hint'),
  logNoteInput: document.getElementById('log-note-input'),
  logError: document.getElementById('log-error'),

  detailSection: document.getElementById('detail-section'),
  detailSwatch: document.getElementById('detail-swatch'),
  detailForecastTitle: document.getElementById('detail-forecast-title'),
  detailForecastSubtitle: document.getElementById('detail-forecast-subtitle'),
  editActivePuppyBtn: document.getElementById('edit-active-puppy-btn'),
  forecastSummary: document.getElementById('forecast-summary'),
  milestonesTbody: document.getElementById('milestones-tbody'),
  detailHistoryTitle: document.getElementById('detail-history-title'),
  historyCount: document.getElementById('history-count'),
  historyContainer: document.getElementById('history-container'),

  // Puppy dialog
  puppyDialog: document.getElementById('puppy-dialog'),
  puppyDialogTitle: document.getElementById('puppy-dialog-title'),
  puppyDialogClose: document.getElementById('puppy-dialog-close'),
  puppyForm: document.getElementById('puppy-form'),
  puppyIdInput: document.getElementById('puppy-id-input'),
  puppyNameInput: document.getElementById('puppy-name-input'),
  puppyBirthdateInput: document.getElementById('puppy-birthdate-input'),
  colorPicker: document.getElementById('color-picker'),
  puppySizeSelect: document.getElementById('puppy-size-select'),
  sizePreviewHint: document.getElementById('size-preview-hint'),
  customSizeFields: document.getElementById('custom-size-fields'),
  customLabelInput: document.getElementById('custom-label-input'),
  customSizeSelect: document.getElementById('custom-size-select'),
  customMinInput: document.getElementById('custom-min-input'),
  customMaxInput: document.getElementById('custom-max-input'),
  puppyFormError: document.getElementById('puppy-form-error'),
  deletePuppyBtn: document.getElementById('delete-puppy-btn'),
  deleteConfirmGroup: document.getElementById('delete-confirm-group'),
  confirmDeletePuppyBtn: document.getElementById('confirm-delete-puppy-btn'),
  cancelDeletePuppyBtn: document.getElementById('cancel-delete-puppy-btn'),
  puppyCancelBtn: document.getElementById('puppy-cancel-btn'),

  // Entry dialog
  entryDialog: document.getElementById('entry-dialog'),
  entryDialogClose: document.getElementById('entry-dialog-close'),
  entryForm: document.getElementById('entry-form'),
  entryIdInput: document.getElementById('entry-id-input'),
  entryPuppyIdInput: document.getElementById('entry-puppy-id-input'),
  entryWeightInput: document.getElementById('entry-weight-input'),
  entryUnitSuffix: document.getElementById('entry-unit-suffix'),
  entryDateInput: document.getElementById('entry-date-input'),
  entryNoteInput: document.getElementById('entry-note-input'),
  entryFormError: document.getElementById('entry-form-error'),
  deleteEntryBtn: document.getElementById('delete-entry-btn'),
  entryCancelBtn: document.getElementById('entry-cancel-btn'),
};

// --- Rendering ---
function renderAll() {
  const summaries = state.puppies.map(getPuppySummary);
  const totalLogs = state.puppies.reduce((sum, p) => sum + p.entries.length, 0);

  renderUnitControls();
  renderPuppyCards(summaries);
  renderQuickLogForm(summaries, totalLogs);
  renderChartFilterBar(summaries);
  renderGrowthChart(summaries);
  renderDetailSection(summaries);
}

function renderUnitControls() {
  const isLb = state.unit === 'lb';
  el.unitLbBtn.classList.toggle('is-active', isLb);
  el.unitLbBtn.setAttribute('aria-pressed', String(isLb));
  el.unitKgBtn.classList.toggle('is-active', !isLb);
  el.unitKgBtn.setAttribute('aria-pressed', String(!isLb));
  el.logUnitSuffix.textContent = state.unit;
  el.entryUnitSuffix.textContent = state.unit;
  document.querySelectorAll('.custom-unit-label').forEach((n) => {
    n.textContent = state.unit;
  });
}

function renderPuppyCards(summaries) {
  const cardsHtml = summaries
    .map(({ puppy, prediction, latest, deltaKg, deltaDays, currentAgeWeeks }) => {
      const selected = puppy.id === state.activePuppyId;
      const sexLabel = puppy.sex === 'male' ? 'Male' : puppy.sex === 'female' ? 'Female' : '';
      const ageLabel = currentAgeWeeks !== null && currentAgeWeeks >= 0 ? formatAgeWeeks(currentAgeWeeks) : 'Set birthday';
      const metaParts = [prediction.spec.name, sexLabel, ageLabel].filter(Boolean);

      const latestHtml = latest
        ? `<div class="text-lg font-semibold leading-tight text-slate-900 tabular-nums">${escapeHTML(formatWeight(latest.weightKg))}</div>
           <div class="mt-0.5 text-xs text-slate-500 tabular-nums">${
             deltaKg !== null && deltaDays > 0
               ? `<span class="font-medium text-emerald-700">${deltaKg >= 0 ? '+' : ''}${escapeHTML(formatWeight(deltaKg))}</span> in ${deltaDays} d`
               : escapeHTML(formatDateNice(latest.date))
           }</div>`
        : `<div class="pt-0.5 text-sm font-medium text-slate-400">No weights yet</div>
           <div class="mt-0.5 text-xs text-slate-400">Log first weigh-in</div>`;

      const pct = prediction.latestFraction !== null
        ? Math.min(100, Math.round(prediction.latestFraction * 100))
        : currentAgeWeeks !== null && currentAgeWeeks >= 0
          ? Math.min(100, Math.round(growthFraction(prediction.spec.sizeId, currentAgeWeeks) * 100))
          : 0;

      const progressRight = latest || (currentAgeWeeks !== null && currentAgeWeeks >= 0)
        ? `${pct}% of adult`
        : `${prediction.spec.sizeLabel} curve`;

      const selectedClasses = selected
        ? 'ring-2 ring-slate-900/10 border-slate-400 shadow-sm'
        : 'border-slate-200 hover:border-slate-300';

      return `
        <div
          class="puppy-card flex cursor-pointer flex-col gap-3.5 rounded-xl border bg-white p-4 text-left transition ${selectedClasses}"
          data-puppy-id="${escapeHTML(puppy.id)}"
          role="button"
          tabindex="0"
          aria-pressed="${selected}"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-start gap-2.5">
              <span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style="background: ${escapeHTML(puppy.color)}" aria-hidden="true"></span>
              <div class="min-w-0">
                <h3 class="truncate text-base font-semibold leading-snug text-slate-900">${escapeHTML(puppy.name)}</h3>
                <p class="text-xs text-slate-500">${escapeHTML(metaParts.join(' · '))}</p>
              </div>
            </div>
            <button type="button" class="rounded-md px-2 py-1 text-xs font-medium text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" data-edit-puppy="${escapeHTML(puppy.id)}" aria-label="Edit ${escapeHTML(puppy.name)}">Edit</button>
          </div>

          <div class="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
            <div>
              <span class="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Latest</span>
              ${latestHtml}
            </div>
            <div>
              <span class="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Est. adult</span>
              <div class="text-lg font-semibold leading-tight text-slate-900 tabular-nums">${escapeHTML(formatWeight(prediction.adultKg))}</div>
              <div class="mt-0.5 text-xs text-slate-500 tabular-nums">${escapeHTML(formatRange(prediction.lowKg, prediction.highKg))}</div>
            </div>
          </div>

          <div>
            <div class="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div class="h-full rounded-full transition-all duration-300" style="width: ${pct}%; background: ${escapeHTML(puppy.color)}"></div>
            </div>
            <div class="mt-1.5 flex justify-between text-[11px] text-slate-500 tabular-nums">
              <span>${escapeHTML(prediction.confidenceLabel)}</span>
              <span>${escapeHTML(progressRight)}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const addCardHtml = `
    <button type="button" id="add-puppy-card-btn" class="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-sm font-medium text-slate-500 transition hover:border-slate-400 hover:bg-white hover:text-slate-800">
      <span class="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200/70">
        <svg class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 3V13M3 8H13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      </span>
      <span>Add another puppy</span>
    </button>
  `;

  el.puppyCards.innerHTML = cardsHtml + addCardHtml;

  el.puppyCards.querySelectorAll('.puppy-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit-puppy]')) return;
      selectPuppy(card.dataset.puppyId);
    });
    card.addEventListener('keydown', (e) => {
      if (e.target.closest('[data-edit-puppy]')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectPuppy(card.dataset.puppyId);
      }
    });
  });

  el.puppyCards.querySelectorAll('[data-edit-puppy]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPuppyDialog(btn.dataset.editPuppy);
    });
  });

  document.getElementById('add-puppy-card-btn')?.addEventListener('click', () => openPuppyDialog(null));
}

function renderQuickLogForm(summaries, totalLogs) {
  const hasPuppies = summaries.length > 0;
  el.logPuppySelect.innerHTML = hasPuppies
    ? summaries
        .map(
          ({ puppy }) =>
            `<option value="${escapeHTML(puppy.id)}"${puppy.id === state.activePuppyId ? ' selected' : ''}>${escapeHTML(puppy.name)}</option>`
        )
        .join('')
    : '<option value="">Add a puppy first</option>';

  el.logPuppySelect.disabled = !hasPuppies;
  el.logWeightInput.disabled = !hasPuppies;
  el.logDateInput.disabled = !hasPuppies;
  el.logNoteInput.disabled = !hasPuppies;
  document.getElementById('log-submit-btn').disabled = !hasPuppies;

  if (!el.logDateInput.value) {
    el.logDateInput.value = todayISO();
  }

  updateLogAgeHint();
  el.starterSampleBanner.hidden = totalLogs > 0;
}

function updateLogAgeHint() {
  const puppy = state.puppies.find((p) => p.id === el.logPuppySelect.value);
  el.logAgeHint.className = 'min-h-[16px] text-xs text-slate-500';

  if (!puppy) {
    el.logAgeHint.textContent = '';
    return;
  }

  if (!puppy.birthDate) {
    el.logAgeHint.className = 'min-h-[16px] text-xs text-amber-700';
    el.logAgeHint.innerHTML = `Add ${escapeHTML(puppy.name)}'s birth date to plot this weight. <button type="button" class="font-medium underline" id="hint-edit-bday">Set birth date</button>`;
    document.getElementById('hint-edit-bday')?.addEventListener('click', () => openPuppyDialog(puppy.id));
    return;
  }

  const weeks = ageWeeksBetween(puppy.birthDate, el.logDateInput.value);
  if (weeks === null) {
    el.logAgeHint.textContent = '';
    return;
  }
  if (weeks < 0) {
    el.logAgeHint.className = 'min-h-[16px] text-xs text-amber-700';
    el.logAgeHint.textContent = 'Date is before birth date — choose a date on or after birth.';
    return;
  }
  const frac = Math.round(growthFraction(resolveSizeSpec(puppy).sizeId, weeks) * 100);
  el.logAgeHint.textContent = `Age at weigh-in: ${formatAgeWeeks(weeks)} (~${frac}% of adult curve)`;
}

function renderChartFilterBar(summaries) {
  if (summaries.length === 0) {
    el.chartFilterBar.innerHTML = '';
    return;
  }

  const allActive = state.chartScope === 'all';
  const chipBase = 'filter-chip inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition';
  const activeCls = 'border-slate-300 bg-slate-900 text-white';
  const idleCls = 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100';

  const chips = [
    `<button type="button" class="${chipBase} ${allActive ? activeCls : idleCls}" data-scope="all">All</button>`,
    ...summaries.map(
      ({ puppy }) => `
        <button type="button" class="${chipBase} ${state.chartScope === puppy.id ? activeCls : idleCls}" data-scope="${escapeHTML(puppy.id)}">
          <span class="h-2 w-2 rounded-full" style="background: ${escapeHTML(puppy.color)}"></span>
          <span>${escapeHTML(puppy.name)}</span>
        </button>
      `
    ),
  ];

  el.chartFilterBar.innerHTML = chips.join('');
  el.chartFilterBar.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.chartScope = chip.dataset.scope;
      if (state.chartScope !== 'all') {
        state.activePuppyId = state.chartScope;
      }
      saveState();
      renderAll();
    });
  });
}

// --- Custom SVG Growth Chart ---
function niceAxisMax(rawMax) {
  if (rawMax <= 10) return Math.ceil(rawMax / 2) * 2;
  if (rawMax <= 30) return Math.ceil(rawMax / 5) * 5;
  if (rawMax <= 80) return Math.ceil(rawMax / 10) * 10;
  if (rawMax <= 180) return Math.ceil(rawMax / 20) * 20;
  return Math.ceil(rawMax / 50) * 50;
}

function renderGrowthChart(summaries) {
  const svg = el.growthChart;
  const visible = state.chartScope === 'all'
    ? summaries
    : summaries.filter((s) => s.puppy.id === state.chartScope);

  if (visible.length === 0) {
    svg.innerHTML = `<text x="360" y="170" text-anchor="middle" fill="#94a3b8" font-size="14">Add a puppy to see projected growth curves.</text>`;
    el.chartSubtitle.textContent = 'No puppies added yet';
    chartInteractionData = null;
    return;
  }

  const singleMode = visible.length === 1;
  el.legendBandItem.hidden = !singleMode;
  el.chartSubtitle.textContent = singleMode
    ? `${visible[0].puppy.name} · ${visible[0].prediction.spec.name}`
    : `Comparing ${visible.length} puppies across their size growth curves`;

  const W = 720;
  const H = 340;
  const pad = { top: 22, right: 26, bottom: 44, left: 54 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  let maxWeeks = Math.max(...visible.map((s) => s.prediction.spec.profile.chartMaxWeeks));
  for (const s of visible) {
    if (s.prediction.latestAgeWeeks && s.prediction.latestAgeWeeks + 8 > maxWeeks) {
      maxWeeks = Math.ceil((s.prediction.latestAgeWeeks + 8) / 8) * 8;
    }
  }
  maxWeeks = Math.max(52, Math.min(130, maxWeeks));

  let rawMaxKg = 0;
  for (const s of visible) {
    rawMaxKg = Math.max(rawMaxKg, s.prediction.highKg, s.prediction.spec.maxKg);
    for (const e of s.entriesWithAge) {
      rawMaxKg = Math.max(rawMaxKg, e.weightKg);
    }
  }
  const yMaxUnit = niceAxisMax(Math.max(8, toDisplayUnit(rawMaxKg) * 1.1));

  const xScale = (w) => pad.left + (w / maxWeeks) * plotW;
  const yScale = (kg) => pad.top + plotH - (toDisplayUnit(kg) / yMaxUnit) * plotH;

  // Gridlines
  const ySteps = 5;
  let gridSvg = '';
  for (let i = 0; i <= ySteps; i++) {
    const val = (yMaxUnit / ySteps) * i;
    const y = pad.top + plotH - (i / ySteps) * plotH;
    gridSvg += `
      <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${i === 0 ? '#cbd5e1' : '#e2e8f0'}" stroke-width="1"/>
      <text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="11.5" font-weight="500">${Math.round(val)}</text>
    `;
  }
  gridSvg += `<text x="${pad.left - 10}" y="${pad.top - 8}" text-anchor="end" fill="#475569" font-size="11" font-weight="600">${state.unit}</text>`;

  // X ticks
  const xTickStep = maxWeeks <= 60 ? 8 : maxWeeks <= 80 ? 12 : 16;
  const xTicks = [];
  for (let w = 0; w <= maxWeeks; w += xTickStep) xTicks.push(w);
  if (xTicks[xTicks.length - 1] < maxWeeks - 4) xTicks.push(maxWeeks);

  for (const w of xTicks) {
    const x = xScale(w);
    const label = w === 0 ? 'Birth' : formatAgeShort(w);
    gridSvg += `
      <line x1="${x}" y1="${pad.top + plotH}" x2="${x}" y2="${pad.top + plotH + 5}" stroke="#cbd5e1" stroke-width="1"/>
      <text x="${x}" y="${pad.top + plotH + 20}" text-anchor="middle" fill="#64748b" font-size="11.5" font-weight="500">${label}</text>
    `;
  }
  gridSvg += `<text x="${pad.left + plotW / 2}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-size="11" font-weight="600">Age</text>`;

  // Today marker(s)
  let todaySvg = '';
  const todayAges = visible
    .filter((s) => s.currentAgeWeeks !== null && s.currentAgeWeeks > 0 && s.currentAgeWeeks <= maxWeeks)
    .map((s) => ({ name: s.puppy.name, age: s.currentAgeWeeks, color: s.puppy.color }));

  el.legendTodayItem.hidden = todayAges.length === 0;
  if (singleMode && todayAges.length === 1) {
    const tx = xScale(todayAges[0].age);
    todaySvg = `
      <line x1="${tx}" y1="${pad.top}" x2="${tx}" y2="${pad.top + plotH}" stroke="#64748b" stroke-width="1.4" stroke-dasharray="2 4"/>
      <text x="${Math.min(W - pad.right - 2, Math.max(pad.left + 2, tx + 5))}" y="${pad.top + 11}" fill="#475569" font-size="10.5" font-weight="600">Today</text>
    `;
  } else if (todayAges.length > 0) {
    for (const t of todayAges) {
      const tx = xScale(t.age);
      todaySvg += `<line x1="${tx}" y1="${pad.top}" x2="${tx}" y2="${pad.top + plotH}" stroke="${escapeHTML(t.color)}" stroke-opacity="0.35" stroke-width="1.3" stroke-dasharray="2 4"/>`;
    }
  }

  // Size typical range band (single puppy focus only)
  const samples = 48;
  let bandSvg = '';
  if (singleMode) {
    const s = visible[0];
    const upper = [];
    const lower = [];
    for (let i = 0; i <= samples; i++) {
      const w = (maxWeeks * i) / samples;
      const frac = growthFraction(s.prediction.spec.sizeId, w);
      upper.push(`${xScale(w).toFixed(1)},${yScale(s.prediction.spec.maxKg * frac).toFixed(1)}`);
      lower.unshift(`${xScale(w).toFixed(1)},${yScale(s.prediction.spec.minKg * frac).toFixed(1)}`);
    }
    bandSvg = `<polygon points="${upper.concat(lower).join(' ')}" fill="${escapeHTML(s.puppy.color)}" fill-opacity="0.12"/>`;
  }

  // Curves and actual logged points
  let seriesSvg = '';
  for (const s of visible) {
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const w = (maxWeeks * i) / samples;
      const kg = predictWeightAtAge(s.prediction, w);
      pts.push(`${i === 0 ? 'M' : 'L'}${xScale(w).toFixed(1)},${yScale(kg).toFixed(1)}`);
    }
    seriesSvg += `<path d="${pts.join(' ')}" fill="none" stroke="${escapeHTML(s.puppy.color)}" stroke-width="2.2" stroke-dasharray="6 5" stroke-linecap="round" stroke-opacity="0.88"/>`;

    const agedEntries = s.entriesWithAge.filter((e) => e.ageWeeks !== null && e.ageWeeks >= 0);
    if (agedEntries.length >= 2) {
      const actualPath = agedEntries
        .map((e, i) => `${i === 0 ? 'M' : 'L'}${xScale(Math.min(maxWeeks, e.ageWeeks)).toFixed(1)},${yScale(e.weightKg).toFixed(1)}`)
        .join(' ');
      seriesSvg += `<path d="${actualPath}" fill="none" stroke="${escapeHTML(s.puppy.color)}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
    }

    for (const e of agedEntries) {
      const cx = xScale(Math.min(maxWeeks, e.ageWeeks));
      const cy = yScale(e.weightKg);
      seriesSvg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.8" fill="${escapeHTML(s.puppy.color)}" stroke="#ffffff" stroke-width="2"/>`;
    }

    const endX = xScale(maxWeeks);
    const endY = yScale(s.prediction.adultKg);
    seriesSvg += `<circle cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="3.2" fill="${escapeHTML(s.puppy.color)}" fill-opacity="0.65"/>`;
  }

  const crosshairSvg = `
    <g id="chart-crosshair" style="display: none; pointer-events: none;">
      <line id="crosshair-line" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="#0f172a" stroke-opacity="0.28" stroke-width="1"/>
      <g id="crosshair-dots"></g>
    </g>
    <rect id="chart-hit-area" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor: crosshair;"/>
  `;

  svg.innerHTML = `${gridSvg}${bandSvg}${todaySvg}${seriesSvg}${crosshairSvg}`;

  chartInteractionData = { W, H, pad, plotW, plotH, maxWeeks, yScale, xScale, visible, singleMode };

  const hitArea = document.getElementById('chart-hit-area');
  hitArea.addEventListener('pointermove', handleChartPointerMove);
  hitArea.addEventListener('pointerdown', handleChartPointerMove);
  hitArea.addEventListener('pointerleave', hideChartTooltip);
}

function handleChartPointerMove(e) {
  if (!chartInteractionData) return;
  const { W, pad, plotW, maxWeeks, yScale, visible, singleMode } = chartInteractionData;
  const rect = el.growthChart.getBoundingClientRect();
  const relX = ((e.clientX - rect.left) / rect.width) * W;
  const clampedX = Math.max(pad.left, Math.min(pad.left + plotW, relX));
  const week = ((clampedX - pad.left) / plotW) * maxWeeks;

  const crosshair = document.getElementById('chart-crosshair');
  const line = document.getElementById('crosshair-line');
  const dots = document.getElementById('crosshair-dots');
  if (!crosshair || !line || !dots) return;

  crosshair.style.display = 'block';
  line.setAttribute('x1', clampedX.toFixed(1));
  line.setAttribute('x2', clampedX.toFixed(1));

  let dotsSvg = '';
  let rowsHtml = `<div class="mb-1.5 border-b border-white/15 pb-1 font-semibold text-slate-200">Age ${escapeHTML(formatAgeWeeks(week))}</div>`;

  for (const s of visible) {
    const predKg = predictWeightAtAge(s.prediction, week);
    const cy = yScale(predKg);
    dotsSvg += `<circle cx="${clampedX.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="${escapeHTML(s.puppy.color)}" stroke="#fff" stroke-width="1.8"/>`;

    let nearest = null;
    let bestDist = 1.5;
    for (const entry of s.entriesWithAge) {
      if (entry.ageWeeks === null || entry.ageWeeks < 0) continue;
      const dist = Math.abs(entry.ageWeeks - week);
      if (dist <= bestDist) {
        bestDist = dist;
        nearest = entry;
      }
    }

    rowsHtml += `
      <div class="mt-1 flex items-center justify-between gap-3">
        <span class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-full" style="background:${escapeHTML(s.puppy.color)}"></span>${escapeHTML(s.puppy.name)}</span>
        <span class="font-semibold">${escapeHTML(formatWeight(predKg))} est.</span>
      </div>
    `;
    if (nearest) {
      rowsHtml += `<div class="mt-0.5 text-[11px] text-slate-300">Actual (${escapeHTML(formatAgeWeeks(nearest.ageWeeks))}): <strong>${escapeHTML(formatWeight(nearest.weightKg))}</strong></div>`;
    } else if (singleMode) {
      const frac = growthFraction(s.prediction.spec.sizeId, week);
      rowsHtml += `<div class="mt-0.5 text-[11px] text-slate-300">Size range: ${escapeHTML(formatRange(s.prediction.spec.minKg * frac, s.prediction.spec.maxKg * frac))}</div>`;
    }
  }

  dots.innerHTML = dotsSvg;
  el.chartTooltip.innerHTML = rowsHtml;
  el.chartTooltip.hidden = false;

  const stageRect = el.chartStage.getBoundingClientRect();
  const pxX = ((clampedX / W) * rect.width) + (rect.left - stageRect.left);
  const tipW = el.chartTooltip.offsetWidth || 175;
  const placeLeft = pxX > stageRect.width * 0.62;
  const left = placeLeft ? Math.max(8, pxX - tipW - 14) : Math.min(stageRect.width - tipW - 8, pxX + 14);
  el.chartTooltip.style.left = `${left}px`;
  el.chartTooltip.style.top = '18px';
}

function hideChartTooltip() {
  const crosshair = document.getElementById('chart-crosshair');
  if (crosshair) crosshair.style.display = 'none';
  el.chartTooltip.hidden = true;
}

// --- Detail Section (Forecast Milestones + History) ---
function renderDetailSection(summaries) {
  const active = summaries.find((s) => s.puppy.id === state.activePuppyId) || summaries[0];
  if (!active) {
    el.detailSection.hidden = true;
    return;
  }
  el.detailSection.hidden = false;

  const { puppy, prediction, entriesWithAge } = active;
  el.detailSwatch.style.setProperty('--puppy-color', puppy.color);
  el.detailForecastTitle.textContent = `${puppy.name}'s forecast`;
  el.detailForecastSubtitle.textContent = `${prediction.spec.name} growth curve`;

  el.forecastSummary.innerHTML = `
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <span class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Predicted adult weight</span>
        <span class="text-2xl font-semibold text-slate-900 tabular-nums">${escapeHTML(formatWeight(prediction.adultKg))}</span>
        <span class="ml-1 text-xs text-slate-500 tabular-nums">(${escapeHTML(formatRange(prediction.lowKg, prediction.highKg))})</span>
      </div>
      <span class="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">${escapeHTML(prediction.confidenceLabel)}</span>
    </div>
    <p class="mt-2 text-xs leading-relaxed text-slate-600">${escapeHTML(prediction.methodSummary)}</p>
  `;

  const matureWk = prediction.spec.profile.matureWeeks;
  const milestoneWeeks = [8, 12, 16, 26, 39, 52];
  if (matureWk >= 68) milestoneWeeks.push(78);
  if (matureWk >= 88) milestoneWeeks.push(104);

  const milestoneRows = milestoneWeeks.map((wk) => {
    const predKg = predictWeightAtAge(prediction, wk);
    const isAdult = Math.abs(wk - matureWk) <= 10 || wk === milestoneWeeks[milestoneWeeks.length - 1];
    let actual = null;
    let bestDist = 2.0;
    for (const e of entriesWithAge) {
      if (e.ageWeeks === null) continue;
      const d = Math.abs(e.ageWeeks - wk);
      if (d <= bestDist) {
        bestDist = d;
        actual = e;
      }
    }

    const statusBadge = actual
      ? '<span class="inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Logged</span>'
      : isAdult
        ? '<span class="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">Est. adult</span>'
        : '<span class="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">Upcoming</span>';

    return `
      <tr class="${isAdult ? 'bg-slate-50 font-medium' : ''}">
        <td class="py-2.5 pr-3 ${isAdult ? 'pl-2' : ''}">${escapeHTML(formatAgeShort(wk))}</td>
        <td class="py-2.5 pr-3">${escapeHTML(formatWeight(predKg))}</td>
        <td class="py-2.5 pr-3">${actual ? escapeHTML(formatWeight(actual.weightKg)) : '—'}</td>
        <td class="py-2.5 text-right ${isAdult ? 'pr-2' : ''}">${statusBadge}</td>
      </tr>
    `;
  });

  el.milestonesTbody.innerHTML = milestoneRows.join('');

  el.detailHistoryTitle.textContent = `${puppy.name}'s weight history`;
  el.historyCount.textContent = `${entriesWithAge.length} ${entriesWithAge.length === 1 ? 'entry' : 'entries'}`;

  if (entriesWithAge.length === 0) {
    el.historyContainer.innerHTML = `
      <div class="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-7 text-center text-xs text-slate-500">
        <strong class="mb-1 block text-sm font-medium text-slate-800">No weigh-ins logged for ${escapeHTML(puppy.name)} yet</strong>
        Use the form above to record a weight and start personalizing the forecast.
      </div>
    `;
    return;
  }

  const rowsReversed = entriesWithAge
    .map((entry, idx) => {
      const prev = idx > 0 ? entriesWithAge[idx - 1] : null;
      let deltaHtml = '—';
      let rateHtml = '';
      if (prev) {
        const diffKg = entry.weightKg - prev.weightKg;
        const cls = diffKg > 0.01 ? 'font-medium text-emerald-700' : diffKg < -0.01 ? 'font-medium text-red-600' : 'text-slate-600';
        const sign = diffKg > 0 ? '+' : '';
        deltaHtml = `<span class="${cls}">${sign}${escapeHTML(formatWeight(diffKg))}</span>`;
        const days = Math.round((parseDateUTC(entry.date) - parseDateUTC(prev.date)) / (1000 * 60 * 60 * 24));
        if (days > 0) {
          const perWk = (diffKg / days) * 7;
          rateHtml = `<div class="text-[11px] text-slate-400">${perWk > 0 ? '+' : ''}${escapeHTML(formatWeight(perWk))}/wk</div>`;
        }
      }

      return `
        <tr>
          <td class="py-2.5 pr-3">
            <div class="text-slate-900">${escapeHTML(formatDateNice(entry.date))}</div>
            ${entry.note ? `<div class="max-w-[180px] truncate text-[11px] text-slate-400" title="${escapeHTML(entry.note)}">${escapeHTML(entry.note)}</div>` : ''}
          </td>
          <td class="py-2.5 pr-3 text-slate-600">${entry.ageWeeks !== null && entry.ageWeeks >= 0 ? escapeHTML(formatAgeWeeks(entry.ageWeeks)) : '—'}</td>
          <td class="py-2.5 pr-3 font-semibold text-slate-900">${escapeHTML(formatWeight(entry.weightKg))}</td>
          <td class="py-2.5 pr-3">
            <div>${deltaHtml}</div>
            ${rateHtml}
          </td>
          <td class="py-2.5 text-right">
            <button type="button" class="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800" data-edit-entry="${escapeHTML(entry.id)}">Edit</button>
          </td>
        </tr>
      `;
    })
    .reverse()
    .join('');

  el.historyContainer.innerHTML = `
    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-sm tabular-nums" aria-label="Logged weights for ${escapeHTML(puppy.name)}">
        <thead>
          <tr class="border-b border-slate-200 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <th scope="col" class="pb-2 pr-3">Date</th>
            <th scope="col" class="pb-2 pr-3">Age</th>
            <th scope="col" class="pb-2 pr-3">Weight</th>
            <th scope="col" class="pb-2 pr-3">Change</th>
            <th scope="col" class="pb-2 text-right"></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">${rowsReversed}</tbody>
      </table>
    </div>
  `;

  el.historyContainer.querySelectorAll('[data-edit-entry]').forEach((btn) => {
    btn.addEventListener('click', () => openEntryDialog(puppy.id, btn.dataset.editEntry));
  });
}

// --- Actions ---
function selectPuppy(puppyId) {
  state.activePuppyId = puppyId;
  if (state.chartScope !== 'all') {
    state.chartScope = puppyId;
  }
  saveState();
  renderAll();
}

function setUnit(unit) {
  if (state.unit === unit) return;
  state.unit = unit;
  saveState();
  renderAll();
}

function handleQuickLogSubmit(e) {
  e.preventDefault();
  el.logError.hidden = true;

  const puppy = state.puppies.find((p) => p.id === el.logPuppySelect.value);
  if (!puppy) {
    showFormError(el.logError, 'Select or add a puppy first.');
    return;
  }

  const rawWeight = parseFloat(el.logWeightInput.value);
  const date = el.logDateInput.value;
  const note = el.logNoteInput.value.trim();

  if (!Number.isFinite(rawWeight) || rawWeight <= 0) {
    showFormError(el.logError, `Enter a valid weight greater than 0 ${state.unit}.`);
    el.logWeightInput.focus();
    return;
  }

  if (!date) {
    showFormError(el.logError, 'Choose the date of this weigh-in.');
    el.logDateInput.focus();
    return;
  }

  if (puppy.birthDate) {
    const age = ageWeeksBetween(puppy.birthDate, date);
    if (age !== null && age < 0) {
      showFormError(el.logError, 'Weigh-in date cannot be earlier than the puppy’s birth date.');
      return;
    }
  }

  const weightKg = fromDisplayUnit(rawWeight);
  puppy.entries.push({
    id: generateId('w'),
    date,
    weightKg,
    note,
  });

  state.activePuppyId = puppy.id;
  el.logWeightInput.value = '';
  el.logNoteInput.value = '';
  saveState();
  renderAll();
  showToast(`Logged ${formatWeight(weightKg)} for ${puppy.name}`);
}

function showFormError(node, message) {
  node.textContent = message;
  node.hidden = false;
}

// --- Puppy Add/Edit Dialog ---
function populateColorPicker() {
  el.colorPicker.innerHTML = PUPPY_COLORS.map(
    (c) => `
      <button
        type="button"
        class="color-swatch-btn h-6 w-6 rounded-full transition hover:scale-105${dialogColor === c.hex ? ' is-active' : ''}"
        style="--swatch-color: ${c.hex}; background: ${c.hex}"
        data-color="${c.hex}"
        aria-label="${c.label}"
        title="${c.label}"
        aria-checked="${dialogColor === c.hex}"
        role="radio"
      ></button>
    `
  ).join('');

  el.colorPicker.querySelectorAll('.color-swatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      dialogColor = btn.dataset.color;
      populateColorPicker();
    });
  });
}

function updateSexButtons() {
  document.querySelectorAll('.seg-btn[data-sex]').forEach((btn) => {
    const active = btn.dataset.sex === dialogSex;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
}

function populateSizeOptions(selectedId = 'medium') {
  const normalized = normalizeSizeId(selectedId);
  const options = SIZE_LIST.map(
    (s) => `<option value="${s.id}"${normalized === s.id ? ' selected' : ''}>${s.label} (${s.description})</option>`
  );
  options.push(`<option value="custom"${normalized === 'custom' ? ' selected' : ''}>Custom adult weight range…</option>`);
  el.puppySizeSelect.innerHTML = options.join('');
  updateSizePreview();
}

function updateSizePreview() {
  const sizeId = el.puppySizeSelect.value;
  const isCustom = sizeId === 'custom';
  el.customSizeFields.hidden = !isCustom;

  if (isCustom) {
    el.sizePreviewHint.textContent = 'Set the growth curve speed and expected adult weight range below.';
    return;
  }

  const tempSpec = resolveSizeSpec({ sizeId, sex: dialogSex });
  el.sizePreviewHint.textContent = `Typical adult weight: ${formatRange(tempSpec.minKg, tempSpec.maxKg)} · reaches ~90% at ${SIZE_PROFILES[tempSpec.sizeId].t90} wk`;
}

function openPuppyDialog(puppyId) {
  el.puppyFormError.hidden = true;
  el.deleteConfirmGroup.hidden = true;

  const editing = puppyId ? state.puppies.find((p) => p.id === puppyId) : null;
  if (editing) {
    el.puppyDialogTitle.textContent = `Edit ${editing.name}`;
    el.puppyIdInput.value = editing.id;
    el.puppyNameInput.value = editing.name;
    el.puppyBirthdateInput.value = editing.birthDate || '';
    dialogSex = editing.sex;
    dialogColor = editing.color;
    el.customLabelInput.value = editing.customLabel || '';
    el.customSizeSelect.value = editing.customSize || 'medium';
    el.customMinInput.value = toDisplayUnit(editing.customMinKg).toFixed(1).replace(/\.0$/, '');
    el.customMaxInput.value = toDisplayUnit(editing.customMaxKg).toFixed(1).replace(/\.0$/, '');
    populateSizeOptions(editing.sizeId);
    el.deletePuppyBtn.hidden = false;
  } else {
    el.puppyDialogTitle.textContent = 'Add puppy';
    el.puppyIdInput.value = '';
    el.puppyNameInput.value = '';
    el.puppyBirthdateInput.value = '';
    dialogSex = 'unknown';
    dialogColor = PUPPY_COLORS[state.puppies.length % PUPPY_COLORS.length].hex;
    el.customLabelInput.value = '';
    el.customSizeSelect.value = 'medium';
    el.customMinInput.value = Math.round(toDisplayUnit(lbToKg(26)));
    el.customMaxInput.value = Math.round(toDisplayUnit(lbToKg(54)));
    populateSizeOptions('medium');
    el.deletePuppyBtn.hidden = true;
  }

  updateSexButtons();
  populateColorPicker();
  el.puppyDialog.showModal();
  el.puppyNameInput.focus();
}

function handlePuppyFormSubmit(e) {
  e.preventDefault();
  el.puppyFormError.hidden = true;

  const name = el.puppyNameInput.value.trim();
  if (!name) {
    showFormError(el.puppyFormError, 'Give your puppy a name.');
    el.puppyNameInput.focus();
    return;
  }

  const sizeId = el.puppySizeSelect.value || 'medium';
  const birthDate = el.puppyBirthdateInput.value;
  const customSize = el.customSizeSelect.value;
  let customMinKg = lbToKg(SIZE_PROFILES[customSize].defaultMinLb);
  let customMaxKg = lbToKg(SIZE_PROFILES[customSize].defaultMaxLb);

  if (sizeId === 'custom') {
    const minVal = parseFloat(el.customMinInput.value);
    const maxVal = parseFloat(el.customMaxInput.value);
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || minVal <= 0 || maxVal < minVal) {
      showFormError(el.puppyFormError, 'Enter a valid adult weight range (max must be ≥ min).');
      return;
    }
    customMinKg = fromDisplayUnit(minVal);
    customMaxKg = fromDisplayUnit(maxVal);
  }

  const existingId = el.puppyIdInput.value;
  if (existingId) {
    const puppy = state.puppies.find((p) => p.id === existingId);
    if (puppy) {
      puppy.name = name;
      puppy.birthDate = birthDate;
      puppy.sex = dialogSex;
      puppy.color = dialogColor;
      puppy.sizeId = sizeId;
      puppy.customLabel = el.customLabelInput.value.trim();
      puppy.customSize = customSize;
      puppy.customMinKg = customMinKg;
      puppy.customMaxKg = customMaxKg;
      showToast(`Updated ${name}`);
    }
  } else {
    const newPuppy = {
      id: generateId('pup'),
      name,
      birthDate,
      sex: dialogSex,
      color: dialogColor,
      sizeId,
      customLabel: el.customLabelInput.value.trim(),
      customSize,
      customMinKg,
      customMaxKg,
      entries: [],
    };
    state.puppies.push(newPuppy);
    state.activePuppyId = newPuppy.id;
    showToast(`Added ${name}`);
  }

  saveState();
  el.puppyDialog.close();
  renderAll();
}

function confirmDeletePuppy() {
  const id = el.puppyIdInput.value;
  const idx = state.puppies.findIndex((p) => p.id === id);
  if (idx === -1) return;
  const removed = state.puppies[idx].name;
  state.puppies.splice(idx, 1);

  if (state.activePuppyId === id) {
    state.activePuppyId = state.puppies[0]?.id ?? null;
  }
  if (state.chartScope === id) {
    state.chartScope = 'all';
  }

  saveState();
  el.puppyDialog.close();
  renderAll();
  showToast(`Removed ${removed}`);
}

// --- Entry Edit Dialog ---
function openEntryDialog(puppyId, entryId) {
  const puppy = state.puppies.find((p) => p.id === puppyId);
  const entry = puppy?.entries.find((e) => e.id === entryId);
  if (!puppy || !entry) return;

  el.entryFormError.hidden = true;
  el.entryIdInput.value = entry.id;
  el.entryPuppyIdInput.value = puppy.id;
  el.entryWeightInput.value = toDisplayUnit(entry.weightKg).toFixed(1).replace(/\.0$/, '');
  el.entryDateInput.value = entry.date;
  el.entryNoteInput.value = entry.note || '';
  el.entryDialog.showModal();
  el.entryWeightInput.focus();
}

function handleEntryFormSubmit(e) {
  e.preventDefault();
  el.entryFormError.hidden = true;

  const puppy = state.puppies.find((p) => p.id === el.entryPuppyIdInput.value);
  const entry = puppy?.entries.find((item) => item.id === el.entryIdInput.value);
  if (!puppy || !entry) return;

  const rawWeight = parseFloat(el.entryWeightInput.value);
  const date = el.entryDateInput.value;
  if (!Number.isFinite(rawWeight) || rawWeight <= 0) {
    showFormError(el.entryFormError, `Enter a valid weight in ${state.unit}.`);
    return;
  }
  if (!date) {
    showFormError(el.entryFormError, 'Select a valid date.');
    return;
  }
  if (puppy.birthDate && ageWeeksBetween(puppy.birthDate, date) < 0) {
    showFormError(el.entryFormError, 'Date cannot be earlier than the puppy’s birth date.');
    return;
  }

  entry.weightKg = fromDisplayUnit(rawWeight);
  entry.date = date;
  entry.note = el.entryNoteInput.value.trim();

  saveState();
  el.entryDialog.close();
  renderAll();
  showToast('Weigh-in updated');
}

function deleteCurrentEntry() {
  const puppy = state.puppies.find((p) => p.id === el.entryPuppyIdInput.value);
  if (!puppy) return;
  puppy.entries = puppy.entries.filter((item) => item.id !== el.entryIdInput.value);
  saveState();
  el.entryDialog.close();
  renderAll();
  showToast('Weigh-in deleted');
}

// --- Sample Data & Export/Import ---
function loadSampleData() {
  const today = todayISO();
  const mapleBirth = addDaysISO(today, -140); // 20 weeks old
  const biscuitBirth = addDaysISO(today, -112); // 16 weeks old

  state = {
    version: 2,
    unit: state.unit,
    activePuppyId: 'sample-maple',
    chartScope: 'all',
    puppies: [
      {
        id: 'sample-maple',
        name: 'Maple',
        sizeId: 'large',
        sex: 'female',
        birthDate: mapleBirth,
        color: PUPPY_COLORS[0].hex,
        customLabel: '',
        customSize: 'large',
        customMinKg: lbToKg(52),
        customMaxKg: lbToKg(78),
        entries: [
          { id: generateId('w'), date: addDaysISO(mapleBirth, 56), weightKg: lbToKg(10.8), note: 'Gotcha day' },
          { id: generateId('w'), date: addDaysISO(mapleBirth, 77), weightKg: lbToKg(16.4), note: 'First vet check' },
          { id: generateId('w'), date: addDaysISO(mapleBirth, 98), weightKg: lbToKg(22.6), note: '' },
          { id: generateId('w'), date: addDaysISO(mapleBirth, 119), weightKg: lbToKg(28.5), note: 'Boosters' },
          { id: generateId('w'), date: addDaysISO(mapleBirth, 138), weightKg: lbToKg(34.2), note: 'Morning weigh-in' },
        ],
      },
      {
        id: 'sample-biscuit',
        name: 'Biscuit',
        sizeId: 'small',
        sex: 'male',
        birthDate: biscuitBirth,
        color: PUPPY_COLORS[1].hex,
        customLabel: '',
        customSize: 'small',
        customMinKg: lbToKg(14),
        customMaxKg: lbToKg(25),
        entries: [
          { id: generateId('w'), date: addDaysISO(biscuitBirth, 56), weightKg: lbToKg(6.1), note: 'Came home' },
          { id: generateId('w'), date: addDaysISO(biscuitBirth, 77), weightKg: lbToKg(8.9), note: '' },
          { id: generateId('w'), date: addDaysISO(biscuitBirth, 98), weightKg: lbToKg(12.2), note: 'Vet check' },
          { id: generateId('w'), date: addDaysISO(biscuitBirth, 110), weightKg: lbToKg(14.1), note: '' },
        ],
      },
    ],
  };

  saveState();
  renderAll();
  showToast('Loaded sample data for Maple and Biscuit');
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportJSON() {
  const payload = JSON.stringify(state, null, 2);
  downloadFile(`puppy-tracker-backup-${todayISO()}.json`, payload, 'application/json');
  showToast('JSON backup downloaded');
}

function exportCSV() {
  const csvEsc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const lines = [['Puppy', 'Size', 'Sex', 'BirthDate', 'Date', 'AgeWeeks', 'WeightLb', 'WeightKg', 'Note'].join(',')];

  for (const puppy of state.puppies) {
    const spec = resolveSizeSpec(puppy);
    const entries = getEntriesWithAge(puppy);
    for (const e of entries) {
      lines.push(
        [
          csvEsc(puppy.name),
          csvEsc(spec.name),
          csvEsc(puppy.sex),
          csvEsc(puppy.birthDate),
          csvEsc(e.date),
          e.ageWeeks !== null ? e.ageWeeks.toFixed(1) : '',
          kgToLb(e.weightKg).toFixed(2),
          e.weightKg.toFixed(2),
          csvEsc(e.note),
        ].join(',')
      );
    }
  }

  downloadFile(`puppy-tracker-log-${todayISO()}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
  showToast('CSV log downloaded');
}

function handleImportFile(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || !Array.isArray(parsed.puppies)) {
        throw new Error('Invalid format');
      }
      state = normalizeState(parsed);
      saveState();
      renderAll();
      showToast(`Imported ${state.puppies.length} ${state.puppies.length === 1 ? 'puppy' : 'puppies'}`);
    } catch {
      showToast('That file is not a valid Puppy Tracker JSON backup.');
    }
  };
  reader.readAsText(file);
}

function resetAllData() {
  if (!window.confirm('Reset Puppy Tracker back to two blank puppy profiles and erase all logged weights?')) {
    return;
  }
  state = createDefaultState();
  saveState();
  renderAll();
  showToast('All data reset');
}

// --- Dropdown & Events ---
function closeDataMenu() {
  el.dataMenu.hidden = true;
  el.dataMenuBtn.setAttribute('aria-expanded', 'false');
}

function bindEvents() {
  el.unitLbBtn.addEventListener('click', () => setUnit('lb'));
  el.unitKgBtn.addEventListener('click', () => setUnit('kg'));

  el.dataMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !el.dataMenu.hidden;
    el.dataMenu.hidden = open;
    el.dataMenuBtn.setAttribute('aria-expanded', String(!open));
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.menu-wrapper')) closeDataMenu();
  });

  el.loadSampleBtn.addEventListener('click', () => {
    closeDataMenu();
    loadSampleData();
  });
  el.bannerSampleBtn.addEventListener('click', loadSampleData);

  el.exportJsonBtn.addEventListener('click', () => {
    closeDataMenu();
    exportJSON();
  });
  el.exportCsvBtn.addEventListener('click', () => {
    closeDataMenu();
    exportCSV();
  });
  el.importJsonBtn.addEventListener('click', () => {
    closeDataMenu();
    el.importFileInput.click();
  });
  el.importFileInput.addEventListener('change', handleImportFile);
  el.clearDataBtn.addEventListener('click', () => {
    closeDataMenu();
    resetAllData();
  });

  el.addPuppyTopBtn.addEventListener('click', () => openPuppyDialog(null));
  el.editActivePuppyBtn.addEventListener('click', () => {
    if (state.activePuppyId) openPuppyDialog(state.activePuppyId);
  });

  el.quickLogForm.addEventListener('submit', handleQuickLogSubmit);
  el.logPuppySelect.addEventListener('change', () => {
    state.activePuppyId = el.logPuppySelect.value;
    saveState();
    renderAll();
  });
  el.logDateInput.addEventListener('change', updateLogAgeHint);

  // Puppy dialog events
  el.puppyDialogClose.addEventListener('click', () => el.puppyDialog.close());
  el.puppyCancelBtn.addEventListener('click', () => el.puppyDialog.close());
  el.puppyForm.addEventListener('submit', handlePuppyFormSubmit);

  el.puppySizeSelect.addEventListener('change', updateSizePreview);

  document.querySelectorAll('.seg-btn[data-sex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dialogSex = btn.dataset.sex;
      updateSexButtons();
      updateSizePreview();
    });
  });

  el.deletePuppyBtn.addEventListener('click', () => {
    el.deletePuppyBtn.hidden = true;
    el.deleteConfirmGroup.hidden = false;
  });
  el.cancelDeletePuppyBtn.addEventListener('click', () => {
    el.deleteConfirmGroup.hidden = true;
    el.deletePuppyBtn.hidden = false;
  });
  el.confirmDeletePuppyBtn.addEventListener('click', confirmDeletePuppy);

  // Entry dialog events
  el.entryDialogClose.addEventListener('click', () => el.entryDialog.close());
  el.entryCancelBtn.addEventListener('click', () => el.entryDialog.close());
  el.entryForm.addEventListener('submit', handleEntryFormSubmit);
  el.deleteEntryBtn.addEventListener('click', deleteCurrentEntry);

  [el.puppyDialog, el.entryDialog].forEach((dlg) => {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  });
}

// --- Boot ---
el.logDateInput.value = todayISO();
bindEvents();
renderAll();
