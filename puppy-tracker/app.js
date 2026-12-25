import {
  BREEDS,
  BREED_BY_ID,
  BREED_GROUPS,
  PUPPY_COLORS,
  SIZE_PROFILES,
  growthFraction,
  kgToLb,
  lbToKg,
  predictAdultWeight,
  predictWeightAtAge,
  resolveBreedSpec,
} from './breeds.js';

const STORAGE_KEY = 'rrhartjr.puppyTracker.v1';

// Default state starts with two ready-to-configure puppy profiles (no fake logs)
function createDefaultState() {
  return {
    version: 1,
    unit: 'lb',
    activePuppyId: 'pup-1',
    chartScope: 'all', // 'all' or a puppy id
    puppies: [
      {
        id: 'pup-1',
        name: 'Puppy 1',
        breedId: 'mixed-large',
        sex: 'unknown',
        birthDate: '',
        color: PUPPY_COLORS[0].hex,
        customBreedName: '',
        customSize: 'large',
        customMinKg: lbToKg(55),
        customMaxKg: lbToKg(85),
        entries: [],
      },
      {
        id: 'pup-2',
        name: 'Puppy 2',
        breedId: 'mixed-medium',
        sex: 'unknown',
        birthDate: '',
        color: PUPPY_COLORS[1].hex,
        customBreedName: '',
        customSize: 'medium',
        customMinKg: lbToKg(28),
        customMaxKg: lbToKg(52),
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
    breedId: p.breedId === 'custom' || BREED_BY_ID[p.breedId] ? p.breedId : 'mixed-medium',
    sex: ['male', 'female', 'unknown'].includes(p.sex) ? p.sex : 'unknown',
    birthDate: typeof p.birthDate === 'string' ? p.birthDate : '',
    color: typeof p.color === 'string' && p.color ? p.color : PUPPY_COLORS[i % PUPPY_COLORS.length].hex,
    customBreedName: typeof p.customBreedName === 'string' ? p.customBreedName : '',
    customSize: SIZE_PROFILES[p.customSize] ? p.customSize : 'medium',
    customMinKg: Number(p.customMinKg) > 0 ? Number(p.customMinKg) : lbToKg(25),
    customMaxKg: Number(p.customMaxKg) > 0 ? Number(p.customMaxKg) : lbToKg(50),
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
    version: 1,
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
  detailHistorySubtitle: document.getElementById('detail-history-subtitle'),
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
  breedSearchInput: document.getElementById('breed-search-input'),
  puppyBreedSelect: document.getElementById('puppy-breed-select'),
  breedPreviewHint: document.getElementById('breed-preview-hint'),
  customBreedFields: document.getElementById('custom-breed-fields'),
  customBreedNameInput: document.getElementById('custom-breed-name-input'),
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
        ? `<span class="stat-value">${escapeHTML(formatWeight(latest.weightKg))}</span>
           <span class="stat-sub">${
             deltaKg !== null && deltaDays > 0
               ? `<span class="stat-delta">${deltaKg >= 0 ? '+' : ''}${escapeHTML(formatWeight(deltaKg))}</span> in ${deltaDays} d`
               : escapeHTML(formatDateNice(latest.date))
           }</span>`
        : `<span class="stat-value is-empty">No weights yet</span>
           <span class="stat-sub">Log first weigh-in</span>`;

      const pct = prediction.latestFraction !== null
        ? Math.min(100, Math.round(prediction.latestFraction * 100))
        : currentAgeWeeks !== null && currentAgeWeeks >= 0
          ? Math.min(100, Math.round(growthFraction(prediction.spec.sizeId, currentAgeWeeks) * 100))
          : 0;

      const progressRight = latest || (currentAgeWeeks !== null && currentAgeWeeks >= 0)
        ? `${pct}% of adult`
        : `${prediction.spec.sizeLabel} curve`;

      return `
        <div
          class="puppy-card${selected ? ' is-selected' : ''}"
          style="--puppy-color: ${escapeHTML(puppy.color)}"
          data-puppy-id="${escapeHTML(puppy.id)}"
          role="button"
          tabindex="0"
          aria-pressed="${selected}"
        >
          <div class="puppy-card-top">
            <div class="puppy-identity">
              <span class="puppy-swatch" aria-hidden="true"></span>
              <div style="min-width: 0;">
                <h3 class="puppy-name">${escapeHTML(puppy.name)}</h3>
                <p class="puppy-meta" title="${escapeHTML(metaParts.join(' · '))}">${escapeHTML(metaParts.join(' · '))}</p>
              </div>
            </div>
            <button type="button" class="card-edit-btn" data-edit-puppy="${escapeHTML(puppy.id)}" aria-label="Edit ${escapeHTML(puppy.name)}">Edit</button>
          </div>

          <div class="puppy-stats">
            <div>
              <span class="stat-label">Latest</span>
              ${latestHtml}
            </div>
            <div>
              <span class="stat-label">Est. adult</span>
              <span class="stat-value">${escapeHTML(formatWeight(prediction.adultKg))}</span>
              <span class="stat-sub">${escapeHTML(formatRange(prediction.lowKg, prediction.highKg))}</span>
            </div>
          </div>

          <div class="progress-row">
            <div class="progress-track">
              <div class="progress-fill" style="width: ${pct}%"></div>
            </div>
            <div class="progress-label">
              <span>${escapeHTML(prediction.confidenceLabel)}</span>
              <span>${escapeHTML(progressRight)}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const addCardHtml = `
    <button type="button" id="add-puppy-card-btn" class="add-puppy-card">
      <span class="add-puppy-plus" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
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
  el.logAgeHint.classList.remove('is-warn');

  if (!puppy) {
    el.logAgeHint.textContent = '';
    return;
  }

  if (!puppy.birthDate) {
    el.logAgeHint.classList.add('is-warn');
    el.logAgeHint.innerHTML = `Add ${escapeHTML(puppy.name)}'s birth date to plot this weight on the growth curve. <button type="button" class="text-link" id="hint-edit-bday">Set birth date</button>`;
    document.getElementById('hint-edit-bday')?.addEventListener('click', () => openPuppyDialog(puppy.id));
    return;
  }

  const weeks = ageWeeksBetween(puppy.birthDate, el.logDateInput.value);
  if (weeks === null) {
    el.logAgeHint.textContent = '';
    return;
  }
  if (weeks < 0) {
    el.logAgeHint.classList.add('is-warn');
    el.logAgeHint.textContent = 'Date is before birth date — choose a date on or after birth.';
    return;
  }
  const frac = Math.round(growthFraction(resolveBreedSpec(puppy).sizeId, weeks) * 100);
  el.logAgeHint.textContent = `Age at weigh-in: ${formatAgeWeeks(weeks)} (~${frac}% of adult curve)`;
}

function renderChartFilterBar(summaries) {
  if (summaries.length === 0) {
    el.chartFilterBar.innerHTML = '';
    return;
  }

  const allActive = state.chartScope === 'all';
  const chips = [
    `<button type="button" class="filter-chip${allActive ? ' is-active' : ''}" data-scope="all">All puppies</button>`,
    ...summaries.map(
      ({ puppy }) => `
        <button type="button" class="filter-chip${state.chartScope === puppy.id ? ' is-active' : ''}" data-scope="${escapeHTML(puppy.id)}">
          <span class="chip-dot" style="background: ${escapeHTML(puppy.color)}"></span>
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
    svg.innerHTML = `<text x="360" y="170" text-anchor="middle" fill="#7f8781" font-size="14">Add a puppy to see projected growth curves.</text>`;
    el.chartSubtitle.textContent = 'No puppies added yet';
    chartInteractionData = null;
    return;
  }

  const singleMode = visible.length === 1;
  el.legendBandItem.hidden = !singleMode;
  el.chartSubtitle.textContent = singleMode
    ? `${visible[0].puppy.name} · ${visible[0].prediction.spec.name} (${visible[0].prediction.spec.sizeLabel} curve)`
    : `Comparing ${visible.length} puppies across their breed growth curves`;

  // Chart dimensions
  const W = 720;
  const H = 340;
  const pad = { top: 22, right: 26, bottom: 44, left: 54 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  // X range: weeks from 0 up to max chart weeks across visible puppies (and latest logged age)
  let maxWeeks = Math.max(...visible.map((s) => s.prediction.spec.profile.chartMaxWeeks));
  for (const s of visible) {
    if (s.prediction.latestAgeWeeks && s.prediction.latestAgeWeeks + 8 > maxWeeks) {
      maxWeeks = Math.ceil((s.prediction.latestAgeWeeks + 8) / 8) * 8;
    }
  }
  maxWeeks = Math.max(52, Math.min(130, maxWeeks));

  // Y range in current display unit
  let rawMaxKg = 0;
  for (const s of visible) {
    rawMaxKg = Math.max(rawMaxKg, s.prediction.highKg, s.prediction.spec.maxKg);
    for (const e of s.entriesWithAge) {
      rawMaxKg = Math.max(rawMaxKg, e.weightKg);
    }
  }
  const yMaxUnit = niceAxisMax(Math.max(8, toDisplayUnit(rawMaxKg) * 1.1));
  const yMinUnit = 0;

  const xScale = (w) => pad.left + (w / maxWeeks) * plotW;
  const yScale = (kg) => {
    const val = toDisplayUnit(kg);
    return pad.top + plotH - ((val - yMinUnit) / (yMaxUnit - yMinUnit)) * plotH;
  };

  // Gridlines
  const ySteps = 5;
  let gridSvg = '';
  for (let i = 0; i <= ySteps; i++) {
    const val = (yMaxUnit / ySteps) * i;
    const y = pad.top + plotH - (i / ySteps) * plotH;
    gridSvg += `
      <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${i === 0 ? '#cec6b8' : '#ece7dc'}" stroke-width="1"/>
      <text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="#7f8781" font-size="11.5" font-weight="500">${Math.round(val)}</text>
    `;
  }

  // Y unit title
  gridSvg += `<text x="${pad.left - 10}" y="${pad.top - 8}" text-anchor="end" fill="#5a635d" font-size="11" font-weight="600">${state.unit}</text>`;

  // X ticks
  const xTickStep = maxWeeks <= 60 ? 8 : maxWeeks <= 80 ? 12 : 16;
  const xTicks = [];
  for (let w = 0; w <= maxWeeks; w += xTickStep) {
    xTicks.push(w);
  }
  if (xTicks[xTicks.length - 1] < maxWeeks - 4) xTicks.push(maxWeeks);

  for (const w of xTicks) {
    const x = xScale(w);
    const label = w === 0 ? 'Birth' : formatAgeShort(w);
    gridSvg += `
      <line x1="${x}" y1="${pad.top + plotH}" x2="${x}" y2="${pad.top + plotH + 5}" stroke="#cec6b8" stroke-width="1"/>
      <text x="${x}" y="${pad.top + plotH + 20}" text-anchor="middle" fill="#7f8781" font-size="11.5" font-weight="500">${label}</text>
    `;
  }

  gridSvg += `<text x="${pad.left + plotW / 2}" y="${H - 6}" text-anchor="middle" fill="#7f8781" font-size="11" font-weight="600">Age</text>`;

  // Today marker(s)
  let todaySvg = '';
  const todayAges = visible
    .filter((s) => s.currentAgeWeeks !== null && s.currentAgeWeeks > 0 && s.currentAgeWeeks <= maxWeeks)
    .map((s) => ({ name: s.puppy.name, age: s.currentAgeWeeks, color: s.puppy.color }));

  el.legendTodayItem.hidden = todayAges.length === 0;
  if (singleMode && todayAges.length === 1) {
    const tx = xScale(todayAges[0].age);
    todaySvg = `
      <line x1="${tx}" y1="${pad.top}" x2="${tx}" y2="${pad.top + plotH}" stroke="#7f8781" stroke-width="1.4" stroke-dasharray="2 4"/>
      <text x="${Math.min(W - pad.right - 2, Math.max(pad.left + 2, tx + 5))}" y="${pad.top + 11}" fill="#5a635d" font-size="10.5" font-weight="600">Today</text>
    `;
  } else if (todayAges.length > 0) {
    for (const t of todayAges) {
      const tx = xScale(t.age);
      todaySvg += `<line x1="${tx}" y1="${pad.top}" x2="${tx}" y2="${pad.top + plotH}" stroke="${escapeHTML(t.color)}" stroke-opacity="0.35" stroke-width="1.3" stroke-dasharray="2 4"/>`;
    }
  }

  // Breed typical range band (single puppy focus only, keeps multi-puppy chart uncluttered)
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

    // Actual connecting line
    const agedEntries = s.entriesWithAge.filter((e) => e.ageWeeks !== null && e.ageWeeks >= 0);
    if (agedEntries.length >= 2) {
      const actualPath = agedEntries
        .map((e, i) => `${i === 0 ? 'M' : 'L'}${xScale(Math.min(maxWeeks, e.ageWeeks)).toFixed(1)},${yScale(e.weightKg).toFixed(1)}`)
        .join(' ');
      seriesSvg += `<path d="${actualPath}" fill="none" stroke="${escapeHTML(s.puppy.color)}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
    }

    // Actual dots
    for (const e of agedEntries) {
      const cx = xScale(Math.min(maxWeeks, e.ageWeeks));
      const cy = yScale(e.weightKg);
      seriesSvg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.8" fill="${escapeHTML(s.puppy.color)}" stroke="#ffffff" stroke-width="2"/>`;
    }

    // Adult target label at right edge
    const endX = xScale(maxWeeks);
    const endY = yScale(s.prediction.adultKg);
    seriesSvg += `<circle cx="${endX.toFixed(1)}" cy="${endY.toFixed(1)}" r="3.2" fill="${escapeHTML(s.puppy.color)}" fill-opacity="0.65"/>`;
  }

  // Interactive hover crosshair overlay elements
  const crosshairSvg = `
    <g id="chart-crosshair" style="display: none; pointer-events: none;">
      <line id="crosshair-line" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="#1e2421" stroke-opacity="0.28" stroke-width="1"/>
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
  const { W, pad, plotW, maxWeeks, xScale, yScale, visible, singleMode } = chartInteractionData;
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
  let rowsHtml = `<div class="tooltip-age">Age ${escapeHTML(formatAgeWeeks(week))}</div>`;

  for (const s of visible) {
    const predKg = predictWeightAtAge(s.prediction, week);
    const cy = yScale(predKg);
    dotsSvg += `<circle cx="${clampedX.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="${escapeHTML(s.puppy.color)}" stroke="#fff" stroke-width="1.8"/>`;

    // Find closest logged measurement within 1.5 weeks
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
      <div class="tooltip-row">
        <span class="tooltip-label"><span class="tooltip-dot" style="background:${escapeHTML(s.puppy.color)}"></span>${escapeHTML(s.puppy.name)}</span>
        <span class="tooltip-val">${escapeHTML(formatWeight(predKg))} est.</span>
      </div>
    `;
    if (nearest) {
      rowsHtml += `<div class="tooltip-sub">Actual (${escapeHTML(formatAgeWeeks(nearest.ageWeeks))}): <strong>${escapeHTML(formatWeight(nearest.weightKg))}</strong></div>`;
    } else if (singleMode) {
      const frac = growthFraction(s.prediction.spec.sizeId, week);
      rowsHtml += `<div class="tooltip-sub">Breed range: ${escapeHTML(formatRange(s.prediction.spec.minKg * frac, s.prediction.spec.maxKg * frac))}</div>`;
    }
  }

  dots.innerHTML = dotsSvg;
  el.chartTooltip.innerHTML = rowsHtml;
  el.chartTooltip.hidden = false;

  // Position tooltip neatly inside chart stage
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
  el.detailForecastSubtitle.textContent = `${prediction.spec.name} · ${prediction.spec.sizeLabel} growth curve`;

  el.forecastSummary.innerHTML = `
    <div class="forecast-top">
      <div>
        <span class="stat-label">Predicted adult weight</span>
        <span class="forecast-big">${escapeHTML(formatWeight(prediction.adultKg))}</span>
        <span class="forecast-range"> (${escapeHTML(formatRange(prediction.lowKg, prediction.highKg))})</span>
      </div>
      <span class="confidence-tag">${escapeHTML(prediction.confidenceLabel)}</span>
    </div>
    <p class="forecast-note">${escapeHTML(prediction.methodSummary)}</p>
  `;

  // Milestones tailored to breed size
  const matureWk = prediction.spec.profile.matureWeeks;
  const milestoneWeeks = [8, 12, 16, 26, 39, 52];
  if (matureWk >= 68) milestoneWeeks.push(78);
  if (matureWk >= 88) milestoneWeeks.push(104);

  const milestoneRows = milestoneWeeks.map((wk) => {
    const predKg = predictWeightAtAge(prediction, wk);
    const isAdult = Math.abs(wk - matureWk) <= 10 || wk === milestoneWeeks[milestoneWeeks.length - 1];
    // Find nearest logged weight within 2 weeks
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
      ? `<span class="status-label status-actual">Logged</span>`
      : isAdult
        ? `<span class="status-label status-adult">Est. adult</span>`
        : `<span class="status-label status-upcoming">Upcoming</span>`;

    return `
      <tr class="${isAdult ? 'is-adult-row' : ''}">
        <td>${escapeHTML(formatAgeShort(wk))}</td>
        <td>${escapeHTML(formatWeight(predKg))}</td>
        <td>${actual ? escapeHTML(formatWeight(actual.weightKg)) : '—'}</td>
        <td>${statusBadge}</td>
      </tr>
    `;
  });

  el.milestonesTbody.innerHTML = milestoneRows.join('');

  // History log (newest first)
  el.detailHistoryTitle.textContent = `${puppy.name}'s weight history`;
  el.historyCount.textContent = `${entriesWithAge.length} ${entriesWithAge.length === 1 ? 'entry' : 'entries'}`;

  if (entriesWithAge.length === 0) {
    el.historyContainer.innerHTML = `
      <div class="empty-state">
        <strong>No weigh-ins logged for ${escapeHTML(puppy.name)} yet</strong>
        Use the quick form above to record a weight and start personalizing the growth forecast.
      </div>
    `;
    return;
  }

  const rowsReversed = entriesWithAge
    .map((entry, idx) => {
      const prev = idx > 0 ? entriesWithAge[idx - 1] : null;
      let deltaHtml = '—';
      let rateHtml = '—';
      if (prev) {
        const diffKg = entry.weightKg - prev.weightKg;
        const cls = diffKg > 0.01 ? 'delta-positive' : diffKg < -0.01 ? 'delta-negative' : '';
        const sign = diffKg > 0 ? '+' : '';
        deltaHtml = `<span class="${cls}">${sign}${escapeHTML(formatWeight(diffKg))}</span>`;
        const days = Math.round((parseDateUTC(entry.date) - parseDateUTC(prev.date)) / (1000 * 60 * 60 * 24));
        if (days > 0) {
          const perWk = (diffKg / days) * 7;
          rateHtml = `${perWk > 0 ? '+' : ''}${escapeHTML(formatWeight(perWk))}/wk`;
        }
      }

      return `
        <tr>
          <td>
            <div>${escapeHTML(formatDateNice(entry.date))}</div>
            ${entry.note ? `<span class="history-note" title="${escapeHTML(entry.note)}">${escapeHTML(entry.note)}</span>` : ''}
          </td>
          <td>${entry.ageWeeks !== null && entry.ageWeeks >= 0 ? escapeHTML(formatAgeWeeks(entry.ageWeeks)) : '—'}</td>
          <td><strong>${escapeHTML(formatWeight(entry.weightKg))}</strong></td>
          <td>
            <div>${deltaHtml}</div>
            ${rateHtml !== '—' ? `<span class="history-note">${rateHtml}</span>` : ''}
          </td>
          <td>
            <button type="button" class="btn btn-ghost btn-sm" data-edit-entry="${escapeHTML(entry.id)}">Edit</button>
          </td>
        </tr>
      `;
    })
    .reverse()
    .join('');

  el.historyContainer.innerHTML = `
    <div class="table-wrap">
      <table class="data-table" aria-label="Logged weights for ${escapeHTML(puppy.name)}">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Age</th>
            <th scope="col">Weight</th>
            <th scope="col">Change</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>${rowsReversed}</tbody>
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
        class="color-swatch-btn${dialogColor === c.hex ? ' is-active' : ''}"
        style="--swatch-color: ${c.hex}"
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

function populateBreedOptions(filterText = '', selectedId = 'mixed-medium') {
  const q = filterText.trim().toLowerCase();
  let html = '';
  let foundSelected = false;

  for (const group of BREED_GROUPS) {
    const items = BREEDS.filter(
      (b) => b.group === group && (
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.size.toLowerCase().includes(q) ||
        (b.aliases && b.aliases.some((alias) => alias.includes(q)))
      )
    );
    if (items.length === 0) continue;
    html += `<optgroup label="${escapeHTML(group)}">`;
    for (const b of items) {
      const sel = b.id === selectedId ? ' selected' : '';
      if (sel) foundSelected = true;
      html += `<option value="${escapeHTML(b.id)}"${sel}>${escapeHTML(b.name)}</option>`;
    }
    html += '</optgroup>';
  }

  html += `<optgroup label="Custom"><option value="custom"${selectedId === 'custom' ? ' selected' : ''}>Custom breed &amp; adult weight…</option></optgroup>`;
  if (selectedId === 'custom') foundSelected = true;

  el.puppyBreedSelect.innerHTML = html;
  if (!foundSelected && el.puppyBreedSelect.options.length > 0) {
    el.puppyBreedSelect.selectedIndex = 0;
  }
  updateBreedPreview();
}

function updateBreedPreview() {
  const breedId = el.puppyBreedSelect.value;
  const isCustom = breedId === 'custom';
  el.customBreedFields.hidden = !isCustom;

  if (isCustom) {
    el.breedPreviewHint.textContent = 'Set the growth curve speed and expected adult range below.';
    return;
  }

  const tempSpec = resolveBreedSpec({ breedId, sex: dialogSex });
  el.breedPreviewHint.textContent = `Typical adult weight: ${formatRange(tempSpec.minKg, tempSpec.maxKg)} · ${tempSpec.sizeLabel} curve (reaches ~90% at ${SIZE_PROFILES[tempSpec.sizeId].t90} wk)`;
}

function openPuppyDialog(puppyId) {
  el.puppyFormError.hidden = true;
  el.deleteConfirmGroup.hidden = true;
  el.breedSearchInput.value = '';

  const editing = puppyId ? state.puppies.find((p) => p.id === puppyId) : null;
  if (editing) {
    el.puppyDialogTitle.textContent = `Edit ${editing.name}`;
    el.puppyIdInput.value = editing.id;
    el.puppyNameInput.value = editing.name;
    el.puppyBirthdateInput.value = editing.birthDate || '';
    dialogSex = editing.sex;
    dialogColor = editing.color;
    el.customBreedNameInput.value = editing.customBreedName || '';
    el.customSizeSelect.value = editing.customSize || 'medium';
    el.customMinInput.value = toDisplayUnit(editing.customMinKg).toFixed(1).replace(/\.0$/, '');
    el.customMaxInput.value = toDisplayUnit(editing.customMaxKg).toFixed(1).replace(/\.0$/, '');
    populateBreedOptions('', editing.breedId);
    el.deletePuppyBtn.hidden = false;
  } else {
    el.puppyDialogTitle.textContent = 'Add puppy';
    el.puppyIdInput.value = '';
    el.puppyNameInput.value = '';
    el.puppyBirthdateInput.value = '';
    dialogSex = 'unknown';
    dialogColor = PUPPY_COLORS[state.puppies.length % PUPPY_COLORS.length].hex;
    el.customBreedNameInput.value = '';
    el.customSizeSelect.value = 'medium';
    el.customMinInput.value = Math.round(toDisplayUnit(lbToKg(30)));
    el.customMaxInput.value = Math.round(toDisplayUnit(lbToKg(55)));
    populateBreedOptions('', 'mixed-medium');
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

  const breedId = el.puppyBreedSelect.value || 'mixed-medium';
  const birthDate = el.puppyBirthdateInput.value;
  const customSize = el.customSizeSelect.value;
  let customMinKg = lbToKg(SIZE_PROFILES[customSize].defaultMinLb);
  let customMaxKg = lbToKg(SIZE_PROFILES[customSize].defaultMaxLb);

  if (breedId === 'custom') {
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
      puppy.breedId = breedId;
      puppy.customBreedName = el.customBreedNameInput.value.trim();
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
      breedId,
      customBreedName: el.customBreedNameInput.value.trim(),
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
    version: 1,
    unit: state.unit,
    activePuppyId: 'sample-maple',
    chartScope: 'all',
    puppies: [
      {
        id: 'sample-maple',
        name: 'Maple',
        breedId: 'golden-retriever',
        sex: 'female',
        birthDate: mapleBirth,
        color: PUPPY_COLORS[0].hex,
        customBreedName: '',
        customSize: 'large',
        customMinKg: lbToKg(55),
        customMaxKg: lbToKg(65),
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
        breedId: 'french-bulldog',
        sex: 'male',
        birthDate: biscuitBirth,
        color: PUPPY_COLORS[1].hex,
        customBreedName: '',
        customSize: 'small',
        customMinKg: lbToKg(20),
        customMaxKg: lbToKg(28),
        entries: [
          { id: generateId('w'), date: addDaysISO(biscuitBirth, 56), weightKg: lbToKg(6.1), note: 'Home from breeder' },
          { id: generateId('w'), date: addDaysISO(biscuitBirth, 77), weightKg: lbToKg(8.9), note: '' },
          { id: generateId('w'), date: addDaysISO(biscuitBirth, 98), weightKg: lbToKg(12.2), note: 'Vet check' },
          { id: generateId('w'), date: addDaysISO(biscuitBirth, 110), weightKg: lbToKg(14.1), note: '' },
        ],
      },
    ],
  };

  saveState();
  renderAll();
  showToast('Loaded example data for Maple and Biscuit');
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
  const lines = [['Puppy', 'Breed', 'Sex', 'BirthDate', 'Date', 'AgeWeeks', 'WeightLb', 'WeightKg', 'Note'].join(',')];

  for (const puppy of state.puppies) {
    const spec = resolveBreedSpec(puppy);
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

  el.breedSearchInput.addEventListener('input', () => {
    populateBreedOptions(el.breedSearchInput.value, el.puppyBreedSelect.value);
  });
  el.puppyBreedSelect.addEventListener('change', updateBreedPreview);

  document.querySelectorAll('.seg-btn[data-sex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dialogSex = btn.dataset.sex;
      updateSexButtons();
      updateBreedPreview();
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

  // Close dialogs on backdrop click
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
