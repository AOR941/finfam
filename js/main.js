/**
 * FINANCES FAMILIARS v0.4 — js/main.js
 * Coordinador principal: estat compartit, navegador temporal ‹ Mes Any ▾ › + Avui,
 * separació entre Alarmes del sistema (⚠) i Avisos de pressupost (🎯), menú ⋯,
 * càrrega instantània IndexedDB + sincronització API v4, mode discreció (👁️) i tooltips.
 */

import {
  extractSpreadsheetId, loadProfiles, saveProfile, deleteProfile,
  getActiveProfile, setActiveProfileId, consumeSetupHash, buildSetupShareUrl,
  getCachedData, saveCachedData, clearCachedToken, ensureAccessToken, fetchNucliData
} from './api.js';

import {
  MESOS, esc, fmtEur, buildModel, calcHeaderStatus
} from './engine.js';

import { initDrawer, openMovsDrawer, openConciliacioDrawer } from './ui-drawer.js';
import { initTabInici, renderInici } from './tab-inici.js';
import { initTabPressupost, renderPressupost } from './tab-pressupost.js';
import { initTabComparatives, setupComparativesControls, renderComparatives } from './tab-comparatives.js';
import { initTabExplorador, setupExplorerFilters, renderExplorador } from './tab-explorador.js';

const S = {
  model: null,
  proc: 'Tots',
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  tab: 'inici',
  discreet: localStorage.getItem('ff_discreet_v02') === '1',
  theme: localStorage.getItem('ff_theme') || 'light',
  tresSort: 'saldo',
  showInactiveAcc: false,
  reimbScope: '12m',
  liqScope: 'tot',
  budPaceIncludeFix: false,
  charts: {},
  isSyncing: false
};

const HEADER_POPOVERS = ['period-popover', 'alarms-popover', 'budget-popover', 'more-popover'];

const drillMap = new Map();
let drillSeq = 0;

function registerDrill(title, ids, opts = {}) {
  const key = 'd' + (++drillSeq);
  drillMap.set(key, { title, ids, opts });
  return key;
}

/* ======================== POPOVERS DE CAPÇALERA ======================== */

function closeAllHeaderPopovers() {
  HEADER_POPOVERS.forEach(id => {
    document.getElementById(id)?.classList.add('hidden');
  });
}

function toggleHeaderPopover(targetId) {
  const el = document.getElementById(targetId);
  if (!el) return;
  const wasHidden = el.classList.contains('hidden');
  closeAllHeaderPopovers();
  if (wasHidden) el.classList.remove('hidden');
}

/* ======================== GRÀFICS AMB SUPORT TEMA + DISCRECIÓ ======================== */

function drawChart(canvasId, cfg) {
  if (!window.Chart) return;
  if (S.charts[canvasId]) {
    S.charts[canvasId].destroy();
    delete S.charts[canvasId];
  }
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const isHoriz = cfg.options?.indexAxis === 'y';
  const valAxis = isHoriz ? 'x' : 'y';
  const catAxis = isHoriz ? 'y' : 'x';

  cfg.options = cfg.options || {};
  cfg.options.scales = cfg.options.scales || {};
  cfg.options.scales[valAxis] = {
    ...cfg.options.scales[valAxis],
    grid: { color: gridColor, ...(cfg.options.scales[valAxis]?.grid || {}) },
    ticks: {
      color: tickColor,
      ...(cfg.options.scales[valAxis]?.ticks || {}),
      callback: (val) => {
        if (S.discreet) return '•••';
        const num = Number(val);
        if (!Number.isFinite(num)) return val;
        if (Math.abs(num) >= 1000) return (num / 1000).toLocaleString('ca-ES', { maximumFractionDigits: 1 }) + 'k €';
        return num.toLocaleString('ca-ES') + ' €';
      }
    }
  };
  cfg.options.scales[catAxis] = {
    ...cfg.options.scales[catAxis],
    grid: { display: false, ...(cfg.options.scales[catAxis]?.grid || {}) },
    ticks: { color: tickColor, ...(cfg.options.scales[catAxis]?.ticks || {}) }
  };

  cfg.options.plugins = cfg.options.plugins || {};
  cfg.options.plugins.legend = {
    labels: { color: tickColor, boxWidth: 12, font: { size: 11.5 } },
    ...(cfg.options.plugins.legend || {})
  };
  cfg.options.plugins.tooltip = {
    ...(cfg.options.plugins.tooltip || {}),
    callbacks: {
      label: (item) => {
        const lbl = item.dataset?.label ? item.dataset.label + ': ' : '';
        const raw = isHoriz ? item.parsed.x : item.parsed.y;
        return lbl + fmtEur(raw, 0, S.discreet);
      }
    }
  };

  S.charts[canvasId] = new window.Chart(ctx, cfg);
}

const helpers = {
  registerDrill,
  drawChart,
  openMovsDrawer,
  openConciliacioDrawer,
  showToast
};

/* ======================== NAVEGACIÓ TEMPORAL ======================== */

function getAvailableYears() {
  const todayYr = S.model ? parseInt(S.model.today.slice(0, 4), 10) : new Date().getFullYear();
  const set = new Set([...(S.model?.years || []), todayYr, S.year]);
  return Array.from(set).sort((a, b) => b - a);
}

function stepMonth(delta) {
  if (!S.model) return;
  let m = S.month + delta;
  let y = S.year;
  if (m < 1) { m = 12; y--; }
  else if (m > 12) { m = 1; y++; }

  const yrs = getAvailableYears();
  const minY = Math.min(...yrs);
  const maxY = Math.max(...yrs) + 1;
  if (y < minY || y > maxY) return;

  S.year = y;
  S.month = m;
  renderAll();
}

function jumpToToday() {
  if (!S.model) return;
  S.year = parseInt(S.model.today.slice(0, 4), 10);
  S.month = parseInt(S.model.today.slice(5, 7), 10);
  closeAllHeaderPopovers();
  renderAll();
}

function renderPeriodControls() {
  if (!S.model) return;
  const todayYr = parseInt(S.model.today.slice(0, 4), 10);
  const todayMo = parseInt(S.model.today.slice(5, 7), 10);

  document.getElementById('lbl-active-period').textContent = `${MESOS[S.month - 1]} ${S.year}`;

  const isTodayPeriod = S.year === todayYr && S.month === todayMo;
  document.getElementById('btn-today').classList.toggle('hidden', isTodayPeriod);

  const yrs = getAvailableYears();
  const selYear = document.getElementById('sel-year');
  selYear.innerHTML = yrs.map(y => `<option value="${y}">${y}</option>`).join('');
  selYear.value = S.year;

  const grid = document.getElementById('period-months-grid');
  grid.innerHTML = MESOS.map((mName, idx) => {
    const mNum = idx + 1;
    const isSel = mNum === S.month;
    const isNow = S.year === todayYr && mNum === todayMo;
    return `<button type="button" class="period-m-btn ${isSel ? 'active' : ''} ${isNow ? 'is-now' : ''}" data-pick-m="${mNum}">${mName}</button>`;
  }).join('');

  grid.querySelectorAll('[data-pick-m]').forEach(btn => {
    btn.addEventListener('click', () => {
      S.month = parseInt(btn.dataset.pickM, 10);
      closeAllHeaderPopovers();
      renderAll();
    });
  });
}

/* ======================== RENDERITZACIÓ GLOBAL I CAPÇALERA ======================== */

function applyRawPayload(rawPayload, sourceLabel = '') {
  const firstLoad = !S.model;
  S.model = buildModel(rawPayload);

  const cfg = S.model.config || {};
  document.getElementById('app-title').textContent = cfg.APP_TITOL || S.model.spreadsheetTitle || 'Finances Familiars';

  if (firstLoad && !localStorage.getItem('ff_theme') && cfg.TEMA_DEFECTE) {
    setTheme(cfg.TEMA_DEFECTE === 'dark' ? 'dark' : 'light');
  }

  // Enllaços directes als fulls (llegits 100% dinàmicament de qualsevol clau URL_* a Config)
  const formatUrlKey = (k) => {
    const raw = k.replace(/^URL_/, '').replace(/_/g, ' ').trim();
    if (raw.toUpperCase() === 'NUCLI') return '📘 Nucli';
    const pretty = raw.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
    return (raw.toUpperCase().startsWith('DIARI') ? '📓 ' : '🔗 ') + pretty;
  };
  const links = Object.entries(cfg)
    .filter(([k, v]) => k.startsWith('URL_') && v && !v.includes('ENGANYAR') && /^https?:\/\//.test(v))
    .sort(([a], [b]) => (a === 'URL_NUCLI' ? -1 : (b === 'URL_NUCLI' ? 1 : a.localeCompare(b))))
    .map(([k, v]) => [formatUrlKey(k), v]);

  document.getElementById('links-list').innerHTML = links.length
    ? links.map(l => `<a href="${esc(l[1])}" target="_blank" rel="noopener">${esc(l[0])} ↗</a>`).join('')
    : `<div style="padding:4px 2px;font-size:12px;color:var(--muted);">Configura URL_DIARI_* a la pestanya Config del Nucli.</div>`;

  // Selector de Diari (dins del menú ⋯)
  const selProc = document.getElementById('sel-proc');
  const prevProc = S.proc;
  selProc.innerHTML = `<option value="Tots">Família (Tots)</option>` +
    S.model.procedencies.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
  S.proc = (prevProc === 'Tots' || S.model.procedencies.includes(prevProc)) ? prevProc : 'Tots';
  selProc.value = S.proc;

  const todayYr = parseInt(S.model.today.slice(0, 4), 10);
  const todayMo = parseInt(S.model.today.slice(5, 7), 10);
  const years = S.model.years;

  if (firstLoad) {
    S.year = years.includes(todayYr) ? todayYr : (years[0] || todayYr);
    S.month = S.year === todayYr ? todayMo : 12;
  }

  setupComparativesControls();
  setupExplorerFilters();
  updateSyncBadge(rawPayload.syncedAt, sourceLabel);
  renderAll();
}

function updateSyncBadge(ts, label) {
  const el = document.getElementById('sync-badge');
  if (!el) return;
  if (!ts) { el.textContent = label || ''; return; }
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const isToday = d.toDateString() === new Date().toDateString();
  const timeStr = isToday ? `${hh}:${mm}` : `${d.getDate()}/${d.getMonth() + 1} ${hh}:${mm}`;
  el.textContent = label ? `${label} (${timeStr})` : `Sincronitzat ${timeStr}`;
}

function switchTab(nextTab) {
  if (!nextTab) return;
  S.tab = nextTab;
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === nextTab);
  });
  ['inici', 'pressupost', 'comparatives', 'explorador'].forEach(t => {
    document.getElementById('tab-' + t).classList.toggle('hidden', t !== nextTab);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}

function renderHeaderStatus() {
  if (!S.model) return;
  const disc = S.discreet;

  // Xip indicador quan hi ha un Diari individual filtrat
  const procChip = document.getElementById('btn-proc-chip');
  if (S.proc !== 'Tots') {
    procChip.textContent = `👤 ${S.proc} ✕`;
    procChip.classList.remove('hidden');
  } else {
    procChip.classList.add('hidden');
  }

  const { diaryStatuses, alarms, budgetAlerts, maxStaleDays } = calcHeaderStatus(S.model, S.year, S.month);
  const fmtD = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '—';

  // 1. Píndola i popover d'Alarmes del Sistema (errors o desactualitzacions)
  const btnAlarms = document.getElementById('btn-alarms-pill');
  const popAlarms = document.getElementById('alarms-popover');

  if (!alarms.length) {
    btnAlarms.className = 'pill ok';
    btnAlarms.innerHTML = `✓ <span class="hide-xs">Al dia</span>`;
  } else {
    const hasErr = alarms.some(a => a.severity === 'err');
    btnAlarms.className = `pill ${hasErr ? 'err' : 'warn'}`;
    btnAlarms.innerHTML = `⚠ ${alarms.length}`;
  }

  const alarmsListHtml = alarms.length
    ? alarms.map(a => {
        if (a.type === 'conc') {
          return `
            <div class="pop-alert-item err clickable" data-pop-act="conc">
              <div><b>⚠ Desquadre de conciliació</b></div>
              <div class="kpi-lbl">Diferència neta: <b>${fmtEur(a.amount, 2, disc)}</b> · Toca per revisar ↗</div>
            </div>
          `;
        }
        if (a.type === 'unknown_cat') {
          const dKey = registerDrill('Moviments amb categoria buida o desconeguda', a.ids, {
            preserveSign: true,
            defaultView: 'movs'
          });
          return `
            <div class="pop-alert-item err clickable" data-drill="${dKey}">
              <div><b>⚠ ${esc(a.title)}</b></div>
              <div class="kpi-lbl">No creuen amb el Diccionari · Toca per veure'ls ↗</div>
            </div>
          `;
        }
        return `
          <div class="pop-alert-item warn clickable" data-pop-proc="${esc(a.proc)}">
            <div><b>⏱️ ${esc(a.title)}</b></div>
            <div class="kpi-lbl">Últim apunt: ${fmtD(a.last)} (llindar ${maxStaleDays}d) · Toca per filtrar Diari</div>
          </div>
        `;
      }).join('')
    : `<div class="pop-ok-box">✓ Cap error de conciliació, categories vàlides i Diaris al dia (≤ ${maxStaleDays} dies).</div>`;

  const diariesHtml = diaryStatuses.map(d => {
    const isStale = d.daysAgo > maxStaleDays && (S.model.activeDiarySet.size === 0 || S.model.activeDiarySet.has(d.proc));
    const futTxt = d.fut ? ` · +${d.fut} fut.` : '';
    return `
      <div class="pop-diary-row">
        <span><b>${esc(d.proc)}</b></span>
        <span class="${isStale ? 'warn' : ''}" style="font-variant-numeric:tabular-nums;">
          ${fmtD(d.last)} <span style="color:var(--muted);font-size:11px;">(fa ${d.daysAgo}d${futTxt})</span>
        </span>
      </div>
    `;
  }).join('');

  popAlarms.innerHTML = `
    <div class="pop-hdr-title">🛡️ Estat del sistema</div>
    <div class="pop-stack">${alarmsListHtml}</div>
    <div class="pop-hdr-title" style="margin-top:10px;">📓 Últim moviment per Diari</div>
    <div class="pop-diary-list">${diariesHtml}</div>
    <button type="button" class="btn-soft" id="btn-pop-conc" style="width:100%;margin-top:10px;">⚖️ Obre taula de conciliació</button>
  `;

  popAlarms.querySelector('[data-pop-act="conc"]')?.addEventListener('click', () => {
    closeAllHeaderPopovers();
    openConciliacioDrawer(false);
  });
  popAlarms.querySelector('#btn-pop-conc')?.addEventListener('click', () => {
    closeAllHeaderPopovers();
    openConciliacioDrawer(false);
  });
  popAlarms.querySelectorAll('[data-pop-proc]').forEach(el => {
    el.addEventListener('click', () => {
      S.proc = el.dataset.popProc;
      document.getElementById('sel-proc').value = S.proc;
      closeAllHeaderPopovers();
      renderAll();
    });
  });

  // 2. Píndola i popover separats per al Seguiment de Pressupost (🎯)
  const btnBud = document.getElementById('btn-budget-pill');
  const popBud = document.getElementById('budget-popover');

  if (!budgetAlerts.length) {
    btnBud.classList.add('hidden');
    popBud.classList.add('hidden');
  } else {
    btnBud.classList.remove('hidden');
    btnBud.innerHTML = `🎯 ${budgetAlerts.length}`;

    popBud.innerHTML = `
      <div class="pop-hdr-title">🎯 Partides sobre pressupost (${budgetAlerts.length})</div>
      <div class="pop-stack">
        ${budgetAlerts.map(b => {
          const dKey = registerDrill(`Excés pressupost: ${b.label}`, b.ids);
          return `
            <div class="pop-alert-item warn clickable" data-drill="${dKey}">
              <div style="display:flex;justify-content:space-between;gap:8px;">
                <b>${esc(b.label)}</b>
                <b class="neg">+${fmtEur(b.excess, 0, disc)}</b>
              </div>
              <div class="kpi-lbl">Gastat ${fmtEur(b.spent, 0, disc)} de ${fmtEur(b.limit, 0, disc)} · Toca per detall ↗</div>
            </div>
          `;
        }).join('')}
      </div>
      <button type="button" class="btn-soft" id="btn-pop-goto-bud" style="width:100%;margin-top:10px;">Veure 2. Pressupost →</button>
    `;

    popBud.querySelector('#btn-pop-goto-bud')?.addEventListener('click', () => {
      closeAllHeaderPopovers();
      switchTab('pressupost');
    });
  }
}

export function renderAll() {
  if (!S.model) return;
  drillMap.clear();
  drillSeq = 0;

  document.querySelectorAll('.lbl-year').forEach(el => { el.textContent = S.year; });
  document.querySelectorAll('.lbl-month-year').forEach(el => {
    el.textContent = `${MESOS[S.month - 1]} ${S.year}`;
  });

  renderPeriodControls();
  renderHeaderStatus();

  if (S.tab === 'inici') renderInici();
  else if (S.tab === 'pressupost') renderPressupost();
  else if (S.tab === 'comparatives') renderComparatives();
  else if (S.tab === 'explorador') renderExplorador();
}

/* ======================== CÀRREGA INSTANTÀNIA + SINCRONITZACIÓ ======================== */

async function syncWithGoogle(interactive = true) {
  const prof = getActiveProfile();
  if (!prof) {
    openSetupModal(true);
    return;
  }
  if (S.isSyncing) return;
  S.isSyncing = true;

  const btnRef = document.getElementById('btn-refresh');
  btnRef.textContent = '⏳';
  if (!S.model) {
    document.getElementById('loader').classList.remove('hidden');
  }

  try {
    let token = await ensureAccessToken(prof, interactive);
    if (!token) {
      if (S.model) updateSyncBadge(S.model.syncedAt, 'Memòria cau · Toca ↻ per connectar');
      else openSetupModal(true);
      return;
    }

    let raw;
    try {
      raw = await fetchNucliData(prof.spreadsheetId, token);
    } catch (err) {
      if (err.status === 401 && interactive) {
        clearCachedToken(prof.id);
        token = await ensureAccessToken(prof, true);
        raw = await fetchNucliData(prof.spreadsheetId, token);
      } else {
        throw err;
      }
    }

    await saveCachedData(prof.spreadsheetId, raw);
    applyRawPayload(raw, 'Sincronitzat');
    closeSetupModal();
    if (interactive) showToast('✓ Dades sincronitzades amb el Nucli');
  } catch (err) {
    console.error(err);
    if (S.model) {
      showToast('⚠ ' + (err.message || 'No s\'ha pogut sincronitzar'));
      updateSyncBadge(S.model.syncedAt, 'Memòria cau');
    } else {
      openSetupModal(true, err.message);
    }
  } finally {
    S.isSyncing = false;
    btnRef.textContent = '↻';
    document.getElementById('loader').classList.add('hidden');
  }
}

async function bootApp() {
  setTheme(S.theme);
  updateDiscreetUI();

  initDrawer(S);
  initTabInici(S, helpers);
  initTabPressupost(S, helpers);
  initTabComparatives(S, helpers);
  initTabExplorador(S, helpers);

  const importedProf = consumeSetupHash();
  if (importedProf) {
    showToast(`📲 Perfil «${importedProf.name}» configurat`);
  }

  const prof = getActiveProfile();
  if (!prof) {
    openSetupModal(true);
    return;
  }

  const cached = await getCachedData(prof.spreadsheetId);
  if (cached?.rawPayload) {
    applyRawPayload(cached.rawPayload, 'Memòria cau');
    syncWithGoogle(false);
  } else {
    openSetupModal(true);
  }
}

/* ======================== MODAL DE CONNEXIÓ I PERFILS ======================== */

function openSetupModal(forceOpen = false, errorMsg = '') {
  closeAllHeaderPopovers();
  const modal = document.getElementById('setup-modal');
  const closeBtn = document.getElementById('btn-close-setup');
  const errBox = document.getElementById('setup-error');

  closeBtn.classList.toggle('hidden', forceOpen && !S.model);
  if (errorMsg) {
    errBox.textContent = errorMsg;
    errBox.classList.remove('hidden');
  } else {
    errBox.classList.add('hidden');
  }

  renderSavedProfilesList();

  const active = getActiveProfile();
  document.getElementById('inp-prof-name').value = active?.name || 'Nucli Sandbox';
  document.getElementById('inp-client-id').value = active?.clientId || '';
  document.getElementById('inp-sheet-id').value = active?.spreadsheetId || '';

  modal.classList.remove('hidden');
}

function closeSetupModal() {
  document.getElementById('setup-modal').classList.add('hidden');
}

function renderSavedProfilesList() {
  const list = loadProfiles();
  const active = getActiveProfile();
  const box = document.getElementById('saved-profiles-box');
  if (!list.length) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="kpi-lbl" style="margin-bottom:6px;">Perfils desats en aquest navegador:</div>
    <div style="display:flex;flex-direction:column;gap:6px;">
      ${list.map(p => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:var(--surface-1);border:1px solid ${p.id === active?.id ? 'var(--accent)' : 'var(--border)'};">
          <div style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;">
            <b>${esc(p.name)}</b> ${p.email ? `<span style="color:var(--muted);">(${esc(p.email)})</span>` : ''}
          </div>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <button type="button" class="btn-soft" data-prof-use="${esc(p.id)}">${p.id === active?.id ? 'Connecta' : 'Activa'}</button>
            <button type="button" class="btn-soft" data-prof-del="${esc(p.id)}" title="Esborra perfil">🗑️</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  box.querySelectorAll('[data-prof-use]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.profUse;
      setActiveProfileId(id);
      const prof = getActiveProfile();
      if (!prof) return;
      document.getElementById('inp-prof-name').value = prof.name;
      document.getElementById('inp-client-id').value = prof.clientId;
      document.getElementById('inp-sheet-id').value = prof.spreadsheetId;
      const cached = await getCachedData(prof.spreadsheetId);
      if (cached?.rawPayload) {
        applyRawPayload(cached.rawPayload, 'Memòria cau');
      }
      syncWithGoogle(true);
    });
  });

  box.querySelectorAll('[data-prof-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      deleteProfile(btn.dataset.profDel);
      renderSavedProfilesList();
    });
  });
}

/* ======================== TEMA, DISCRECIÓ, SCROLL-HIDE I TOOLTIPS ======================== */

function setTheme(theme) {
  S.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('ff_theme', theme);
  if (S.model) renderAll();
}

function updateDiscreetUI() {
  const btn = document.getElementById('btn-discreet');
  btn.textContent = S.discreet ? '🙈' : '👁️';
  btn.classList.toggle('active-toggle', S.discreet);
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2800);
}

function setupScrollHideHeader() {
  const hdr = document.getElementById('app-header');
  let lastY = window.scrollY;
  let ticking = false;

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      const y = window.scrollY;
      const dy = y - lastY;
      if (y < 48 || dy < -7) {
        hdr.classList.remove('hdr-hidden');
      } else if (dy > 12 && y > 70) {
        hdr.classList.add('hdr-hidden');
        closeAllHeaderPopovers();
      }
      lastY = y;
      ticking = false;
    });
  }, { passive: true });
}

function setupTooltips() {
  const pop = document.getElementById('tip-popover');
  let activeEl = null;

  const showTip = (el, txt) => {
    if (!txt) return;
    activeEl = el;
    pop.textContent = txt;
    pop.classList.remove('hidden');

    const rect = el.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    let top = rect.bottom + 8;
    if (top + popRect.height > window.innerHeight - 12) {
      top = Math.max(10, rect.top - popRect.height - 8);
    }
    let left = rect.left + rect.width / 2 - popRect.width / 2;
    left = Math.max(10, Math.min(window.innerWidth - popRect.width - 10, left));

    pop.style.top = `${Math.round(top)}px`;
    pop.style.left = `${Math.round(left)}px`;
  };

  const hideTip = () => {
    activeEl = null;
    pop.classList.add('hidden');
  };

  document.addEventListener('mouseover', (e) => {
    const btn = e.target.closest('.info-tip');
    if (btn) { showTip(btn, btn.getAttribute('data-tip')); return; }
    const hEl = e.target.closest('[data-hover-tip]');
    if (hEl && !e.target.closest('[data-drill]')) {
      showTip(hEl, hEl.getAttribute('data-hover-tip'));
    }
  });
  document.addEventListener('mouseout', (e) => {
    const fromTip = e.target.closest('.info-tip, [data-hover-tip]');
    if (fromTip && fromTip === activeEl && !fromTip.contains(e.relatedTarget)) {
      hideTip();
    }
  });
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.info-tip');
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      if (activeEl === btn && !pop.classList.contains('hidden')) hideTip();
      else showTip(btn, btn.getAttribute('data-tip'));
      return;
    }
    if (activeEl) hideTip();
  });
  window.addEventListener('scroll', () => { if (activeEl) hideTip(); }, { passive: true });
}

/* ======================== LISTENERS PRINCIPALS ======================== */

document.addEventListener('DOMContentLoaded', () => {
  setupScrollHideHeader();
  setupTooltips();

  // Delegació global per a data-drill i tancament de popovers en clicar fora
  document.addEventListener('click', (e) => {
    if (e.target.closest('.info-tip')) return;
    const el = e.target.closest('[data-drill]');
    if (el) {
      const item = drillMap.get(el.dataset.drill);
      if (item) {
        closeAllHeaderPopovers();
        openMovsDrawer(item.title, item.ids, item.opts);
      }
      return;
    }
    if (!e.target.closest('.pop-wrap')) {
      closeAllHeaderPopovers();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllHeaderPopovers();
  });

  // Navegació de pestanyes
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Navegador temporal ‹ Mes Any ▾ › + Avui
  document.getElementById('btn-prev-month').addEventListener('click', () => stepMonth(-1));
  document.getElementById('btn-next-month').addEventListener('click', () => stepMonth(1));
  document.getElementById('btn-today').addEventListener('click', jumpToToday);
  document.getElementById('btn-period-picker').addEventListener('click', () => toggleHeaderPopover('period-popover'));

  document.getElementById('sel-year').addEventListener('change', (e) => {
    S.year = parseInt(e.target.value, 10);
    renderAll();
  });
  document.getElementById('btn-pop-prev-yr').addEventListener('click', () => {
    const yrs = getAvailableYears();
    if (S.year > Math.min(...yrs)) { S.year--; renderAll(); }
  });
  document.getElementById('btn-pop-next-yr').addEventListener('click', () => {
    const yrs = getAvailableYears();
    if (S.year < Math.max(...yrs) + 1) { S.year++; renderAll(); }
  });

  // Píndoles d'estat, pressupost i menú ⋯
  document.getElementById('btn-alarms-pill').addEventListener('click', () => toggleHeaderPopover('alarms-popover'));
  document.getElementById('btn-budget-pill').addEventListener('click', () => toggleHeaderPopover('budget-popover'));
  document.getElementById('btn-more').addEventListener('click', () => toggleHeaderPopover('more-popover'));

  // Selector de Diari i xip de neteja ràpida
  document.getElementById('sel-proc').addEventListener('change', (e) => {
    S.proc = e.target.value;
    closeAllHeaderPopovers();
    renderAll();
  });
  document.getElementById('btn-proc-chip').addEventListener('click', () => {
    S.proc = 'Tots';
    document.getElementById('sel-proc').value = 'Tots';
    renderAll();
  });

  // Accions directes
  document.getElementById('btn-discreet').addEventListener('click', () => {
    S.discreet = !S.discreet;
    localStorage.setItem('ff_discreet_v02', S.discreet ? '1' : '0');
    updateDiscreetUI();
    renderAll();
  });

  document.getElementById('btn-refresh').addEventListener('click', () => syncWithGoogle(true));

  document.getElementById('btn-theme').addEventListener('click', () => {
    setTheme(S.theme === 'dark' ? 'light' : 'dark');
  });

  document.getElementById('btn-more-conc').addEventListener('click', () => {
    closeAllHeaderPopovers();
    openConciliacioDrawer(false);
  });

  document.getElementById('btn-settings').addEventListener('click', () => openSetupModal(false));
  document.getElementById('btn-close-setup').addEventListener('click', closeSetupModal);

  document.getElementById('setup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('inp-prof-name').value.trim();
    const clientId = document.getElementById('inp-client-id').value.trim();
    const sheetRaw = document.getElementById('inp-sheet-id').value.trim();
    const spreadsheetId = extractSpreadsheetId(sheetRaw);

    if (!clientId.includes('.apps.googleusercontent.com')) {
      openSetupModal(true, 'El Client ID ha d\'acabar en .apps.googleusercontent.com');
      return;
    }
    if (spreadsheetId.length < 15) {
      openSetupModal(true, 'L\'ID o URL del Google Sheet no sembla vàlid.');
      return;
    }

    saveProfile({ name, clientId, spreadsheetId });
    await syncWithGoogle(true);
  });

  document.getElementById('btn-share-setup').addEventListener('click', async () => {
    const name = document.getElementById('inp-prof-name').value.trim() || 'Nucli';
    const clientId = document.getElementById('inp-client-id').value.trim();
    const spreadsheetId = extractSpreadsheetId(document.getElementById('inp-sheet-id').value.trim());
    if (!clientId || spreadsheetId.length < 15) {
      showToast('⚠ Omple primer el Client ID i l\'ID del Nucli');
      return;
    }
    const url = buildSetupShareUrl({ name, clientId, spreadsheetId });
    try {
      await navigator.clipboard.writeText(url);
      showToast('📲 Enllaç copiat! Envia\'l al mòbil (WhatsApp/Telegram)');
    } catch {
      window.prompt('Copia aquest enllaç per obrir-lo al mòbil:', url);
    }
  });

  bootApp();
});
