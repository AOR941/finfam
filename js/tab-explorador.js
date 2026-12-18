/**
 * FINANCES FAMILIARS v0.2 — js/tab-explorador.js
 * Pestanya 4 (Explorador): Filtres en cascada (Tipus -> Àrea -> Grup -> Categoria),
 * presets des de Config, barres en positiu i corba acumulada de despesa en pendent negatiu.
 */

import { PALETTE, esc, fmtEur, normKey, movsByProc } from './engine.js';
import { renderMovementsBlock } from './ui-drawer.js';

let S = null;
let H = null;
let lastFilteredIds = [];

export function initTabExplorador(state, helpers) {
  S = state;
  H = helpers;

  document.getElementById('ex-tipus').addEventListener('change', () => {
    populateCascadingDropdowns('tipus');
    renderExplorador();
  });
  document.getElementById('ex-area').addEventListener('change', () => {
    populateCascadingDropdowns('area');
    renderExplorador();
  });
  document.getElementById('ex-grup').addEventListener('change', () => {
    populateCascadingDropdowns('grup');
    renderExplorador();
  });

  ['ex-yfrom', 'ex-yto', 'ex-cat', 'ex-estr', 'ex-nec', 'ex-proj', 'ex-exc', 'ex-period', 'ex-stack'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => renderExplorador());
  });
  document.getElementById('ex-q').addEventListener('input', () => renderExplorador());

  document.getElementById('btn-ex-drawer').addEventListener('click', () => {
    const fTipus = document.getElementById('ex-tipus').value || 'Selecció';
    H.openMovsDrawer(`Explorador: ${fTipus} (${lastFilteredIds.length} movs)`, lastFilteredIds);
  });
}

export function setupExplorerFilters() {
  if (!S?.model) return;
  const years = S.model.years;
  const minY = years[years.length - 1] || 2014;
  const maxY = years[0] || new Date().getFullYear();

  document.getElementById('ex-yfrom').innerHTML =
    years.slice().reverse().map(y => `<option value="${y}">Des de ${y}</option>`).join('');
  document.getElementById('ex-yto').innerHTML =
    years.map(y => `<option value="${y}">Fins a ${y}</option>`).join('');
  document.getElementById('ex-yfrom').value = Math.max(minY, maxY - 5);
  document.getElementById('ex-yto').value = maxY;

  const selT = document.getElementById('ex-tipus');
  selT.innerHTML = S.model.tipusList.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  if (S.model.tipusList.includes('Despesa')) selT.value = 'Despesa';

  const projs = [...new Set([
    ...(S.model.projectes || []).map(p => p.projecte),
    ...S.model.movs.map(m => m.proj)
  ])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ca'));

  document.getElementById('ex-proj').innerHTML =
    `<option value="">Tots els Projectes</option>` +
    projs.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');

  populateCascadingDropdowns('tipus');

  // Botons ràpids (Presets) des de Config (suporta PRESET_1..PRESET_9)
  const cfg = S.model.config || {};
  const presets = [];
  for (let i = 1; i <= 9; i++) {
    const nom = cfg[`PRESET_${i}_NOM`];
    const fil = cfg[`PRESET_${i}_FILTRE`];
    if (nom && fil) presets.push({ nom, fil });
  }

  const presetBox = document.getElementById('preset-btns');
  presetBox.innerHTML =
    presets.map((p, idx) => `<button type="button" class="btn-soft" data-preset-idx="${idx}">⚡ ${esc(p.nom)}</button>`).join('') +
    `<button type="button" class="btn-soft" id="btn-ex-reset">✕ Neteja</button>`;

  presetBox.querySelectorAll('[data-preset-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = presets[Number(btn.dataset.presetIdx)];
      if (p) applyPreset(p.fil);
    });
  });
  document.getElementById('btn-ex-reset').addEventListener('click', () => resetExplorer(true));
}

function populateCascadingDropdowns(changedLevel) {
  if (!S?.model) return;
  const fTipus = document.getElementById('ex-tipus').value;
  const selArea = document.getElementById('ex-area');
  const selGrup = document.getElementById('ex-grup');
  const selCat = document.getElementById('ex-cat');

  const prevArea = changedLevel === 'tipus' ? '' : selArea.value;
  const prevGrup = (changedLevel === 'tipus' || changedLevel === 'area') ? '' : selGrup.value;
  const prevCat = changedLevel === 'grup' ? selCat.value : '';

  const byTipus = S.model.movs.filter(m => !fTipus || m.tipus === fTipus);

  const areas = [...new Set(byTipus.map(m => m.area))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ca'));
  selArea.innerHTML = `<option value="">Totes les Àrees (${areas.length})</option>` +
    areas.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
  if (areas.includes(prevArea)) selArea.value = prevArea;

  const activeArea = selArea.value;
  const byArea = byTipus.filter(m => !activeArea || m.area === activeArea);
  const grups = [...new Set(byArea.map(m => m.grup))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ca'));
  selGrup.innerHTML = `<option value="">Tots els Grups (${grups.length})</option>` +
    grups.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
  if (grups.includes(prevGrup)) selGrup.value = prevGrup;

  const activeGrup = selGrup.value;
  const byGrup = byArea.filter(m => !activeGrup || m.grup === activeGrup);
  const cats = [...new Set(byGrup.map(m => m.cat))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ca'));
  selCat.innerHTML = `<option value="">Totes les Categories (${cats.length})</option>` +
    cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  if (cats.includes(prevCat)) selCat.value = prevCat;
}

function resetExplorer(doRender = true) {
  if (S?.model?.tipusList.includes('Despesa')) {
    document.getElementById('ex-tipus').value = 'Despesa';
  }
  populateCascadingDropdowns('tipus');
  ['ex-area', 'ex-grup', 'ex-cat', 'ex-estr', 'ex-nec', 'ex-proj', 'ex-q'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('ex-exc').value = 'NO_EXT';
  document.getElementById('ex-stack').value = 'total';
  if (doRender) renderExplorador();
}

function applyPreset(expr) {
  resetExplorer(false);
  const parts = String(expr).split(';').map(x => x.trim()).filter(Boolean);
  parts.forEach(part => {
    const [rawK, rawV] = part.split('=').map(s => (s || '').trim());
    const k = normKey(rawK);
    if (k === 'tipus') {
      document.getElementById('ex-tipus').value = rawV;
      populateCascadingDropdowns('tipus');
    } else if (k === 'area') {
      document.getElementById('ex-area').value = rawV;
      populateCascadingDropdowns('area');
    } else if (k === 'grup') {
      document.getElementById('ex-grup').value = rawV;
      populateCascadingDropdowns('grup');
      document.getElementById('ex-stack').value = 'cat';
    } else if (k === 'categoria') {
      document.getElementById('ex-cat').value = rawV;
    } else if (k === 'estructura') {
      document.getElementById('ex-estr').value = rawV;
    } else if (k === 'necessitat') {
      document.getElementById('ex-nec').value = rawV;
    } else if (k === 'projecte') {
      document.getElementById('ex-proj').value = rawV;
    }
  });
  renderExplorador();
}

export function renderExplorador() {
  if (!S?.model) return;
  const disc = S.discreet;
  const fTipus = document.getElementById('ex-tipus').value || 'Despesa';
  const yF = parseInt(document.getElementById('ex-yfrom').value, 10) || 2014;
  const yT = parseInt(document.getElementById('ex-yto').value, 10) || 2100;
  const fArea = document.getElementById('ex-area').value;
  const fGrup = document.getElementById('ex-grup').value;
  const fCat = document.getElementById('ex-cat').value;
  const fEstr = document.getElementById('ex-estr').value;
  const fNec = document.getElementById('ex-nec').value;
  const fProj = document.getElementById('ex-proj').value;
  const fExc = document.getElementById('ex-exc').value;
  const q = document.getElementById('ex-q').value.trim().toLowerCase();
  const period = document.getElementById('ex-period').value;
  const stack = document.getElementById('ex-stack').value;

  const filtered = movsByProc(S.model, S.proc).filter(m => {
    if (fTipus && m.tipus !== fTipus) return false;
    if (m.any < yF || m.any > yT) return false;
    if (fArea && m.area !== fArea) return false;
    if (fGrup && m.grup !== fGrup) return false;
    if (fCat && m.cat !== fCat) return false;
    if (fEstr && m.estr !== fEstr) return false;
    if (fNec && m.nec !== fNec) return false;
    if (fProj && m.proj !== fProj) return false;
    if (fExc === 'NO_EXT' && m.exc === 'Extraordinari') return false;
    if (fExc === 'OPERATIU' && m.exc !== '') return false;
    if ((fExc === 'Imprevist' || fExc === 'Extraordinari') && m.exc !== fExc) return false;
    if (q) {
      const hay = `${m.concepte} ${m.coment} ${m.ent} ${m.cat}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  lastFilteredIds = filtered.map(m => m.id);

  const isExpense = normKey(fTipus) === 'despesa';
  const isIncome = normKey(fTipus) === 'ingres';
  // Magnitud positiva per al resum i barres
  const posVal = (m) => (isIncome ? m.imp : (isExpense ? -m.imp : Math.abs(m.imp)));

  const totalMag = filtered.reduce((s, m) => s + posVal(m), 0);
  const activeMonths = Math.max(1, new Set(filtered.map(m => m.ym)).size);

  document.getElementById('ex-summary').textContent =
    `Total ${fTipus}: ${fmtEur(totalMag, 0, disc)} · Mitjana mes actiu: ${fmtEur(totalMag / activeMonths, 0, disc)} · ${filtered.length} moviments`;

  // Construcció de sèries (barres en positiu; corba acumulada de despesa en pendent negatiu 0 -> -€)
  const buckets = [...new Set(filtered.map(m => period === 'anual' ? String(m.any) : m.ym))].sort();
  let seriesKeys = ['Total'];
  if (stack !== 'total') {
    const volByKey = {};
    filtered.forEach(m => {
      const k = stack === 'cat' ? m.cat : m.grup;
      volByKey[k] = (volByKey[k] || 0) + Math.abs(m.imp);
    });
    seriesKeys = Object.keys(volByKey).sort((a, b) => volByKey[b] - volByKey[a]).slice(0, 12);
  }

  const isLine = period === 'acumulat';
  const negCurve = isLine && isExpense;

  const datasets = seriesKeys.map((sk, idx) => {
    let run = 0;
    const data = buckets.map(b => {
      const sumBucket = filtered
        .filter(m => (period === 'anual' ? String(m.any) : m.ym) === b &&
                     (stack === 'total' || (stack === 'cat' ? m.cat : m.grup) === sk))
        .reduce((s, m) => s + (negCurve ? m.imp : posVal(m)), 0);
      run += sumBucket;
      return Math.round(isLine ? run : Math.max(0, sumBucket));
    });
    const col = PALETTE[idx % PALETTE.length];
    return {
      label: sk,
      data,
      backgroundColor: isLine ? (col + '28') : col,
      borderColor: col,
      fill: isLine ? (stack === 'total' ? 'origin' : true) : false,
      borderWidth: isLine ? 2.3 : 0,
      borderRadius: isLine ? 0 : 4,
      pointRadius: buckets.length > 36 ? 0 : 2,
      tension: 0.18
    };
  });

  H.drawChart('chart-exp', {
    type: isLine ? 'line' : 'bar',
    data: { labels: buckets, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: stack !== 'total' },
        y: {
          stacked: stack !== 'total',
          ...(negCurve ? { max: 0 } : {})
        }
      }
    }
  });

  const sortedRecent = filtered
    .slice()
    .sort((a, b) => b.dVal.localeCompare(a.dVal) || (b.id - a.id))
    .slice(0, 250);

  document.getElementById('ex-movs-box').innerHTML = renderMovementsBlock(sortedRecent, disc);
}
