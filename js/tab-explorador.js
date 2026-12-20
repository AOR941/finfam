/**
 * FINANCES FAMILIARS v0.3 — js/tab-explorador.js
 * Pestanya 4 (Explorador): Filtres en cascada, commutador Columnes vs Àrea apilada sempre en positiu
 * (acumulat continu per defecte + opció reinici anual) i llistat inferior agrupat i desplegable.
 */

import { PALETTE, esc, fmtEur, normKey, movsByProc, getLevelIcon } from './engine.js';
import { renderMovementsBlock } from './ui-drawer.js';

let S = null;
let H = null;
let lastFilteredIds = [];
let chartKind = 'bar'; // 'bar' | 'area'
let expandedGroupKeys = new Set();

export function initTabExplorador(state, helpers) {
  S = state;
  H = helpers;

  document.getElementById('ex-tipus').addEventListener('change', () => {
    expandedGroupKeys.clear();
    populateCascadingDropdowns('tipus');
    renderExplorador();
  });
  document.getElementById('ex-area').addEventListener('change', () => {
    expandedGroupKeys.clear();
    populateCascadingDropdowns('area');
    renderExplorador();
  });
  document.getElementById('ex-grup').addEventListener('change', () => {
    expandedGroupKeys.clear();
    populateCascadingDropdowns('grup');
    renderExplorador();
  });

  ['ex-yfrom', 'ex-yto', 'ex-cat', 'ex-estr', 'ex-nec', 'ex-proj', 'ex-exc', 'ex-period', 'ex-cum-mode', 'ex-stack', 'ex-list-group'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (id !== 'ex-period' && id !== 'ex-cum-mode' && id !== 'ex-stack') expandedGroupKeys.clear();
      renderExplorador();
    });
  });

  document.getElementById('ex-q').addEventListener('input', () => {
    expandedGroupKeys.clear();
    renderExplorador();
  });

  document.querySelectorAll('[data-ex-chart]').forEach(btn => {
    btn.addEventListener('click', () => {
      chartKind = btn.dataset.exChart;
      document.querySelectorAll('[data-ex-chart]').forEach(b => {
        b.classList.toggle('active', b.dataset.exChart === chartKind);
      });
      document.getElementById('ex-period').classList.toggle('hidden', chartKind !== 'bar');
      document.getElementById('ex-cum-mode').classList.toggle('hidden', chartKind !== 'area');
      renderExplorador();
    });
  });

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
  expandedGroupKeys.clear();
  if (S?.model?.tipusList.includes('Despesa')) {
    document.getElementById('ex-tipus').value = 'Despesa';
  }
  populateCascadingDropdowns('tipus');
  ['ex-area', 'ex-grup', 'ex-cat', 'ex-estr', 'ex-nec', 'ex-proj', 'ex-q'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('ex-exc').value = 'NO_EXT';
  document.getElementById('ex-stack').value = 'total';
  document.getElementById('ex-list-group').value = 'auto';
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
      document.getElementById('ex-stack').value = 'grup';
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

function buildContinuousYMs(minYM, maxYM) {
  if (!minYM || !maxYM || minYM > maxYM) return [];
  const out = [];
  let y = parseInt(minYM.slice(0, 4), 10);
  let m = parseInt(minYM.slice(5, 7), 10);
  const endY = parseInt(maxYM.slice(0, 4), 10);
  const endM = parseInt(maxYM.slice(5, 7), 10);
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

function extractSeriesKey(m, stackMode) {
  if (stackMode === 'area') return m.area || 'Sense àrea';
  if (stackMode === 'grup') return m.grup || 'Sense grup';
  if (stackMode === 'cat') return m.cat || 'Sense categoria';
  if (stackMode === 'concepte') return (m.concepte || '').trim() || '(Sense concepte)';
  return 'Total';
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
  const barPeriod = document.getElementById('ex-period').value; // 'mensual' | 'anual'
  const cumMode = document.getElementById('ex-cum-mode').value; // 'continu' | 'ytd'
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
      const hay = `${m.concepte} ${m.coment} ${m.ent} ${m.cat} ${m.grup}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  lastFilteredIds = filtered.map(m => m.id);

  const tNorm = normKey(fTipus);
  const isExpense = tNorm === 'despesa';
  const isIncome = tNorm === 'ingres';
  const rawNet = filtered.reduce((s, m) => s + m.imp, 0);
  const flipSign = isExpense || (!isIncome && rawNet < 0);
  // Magnitud positiva (els imports negatius de despesa generen corba i columnes positives)
  const posVal = (m) => (flipSign ? -m.imp : m.imp);

  const totalMag = filtered.reduce((s, m) => s + posVal(m), 0);

  // Finestra temporal contínua per a mitjanes mensuals realistes i eix X homogeni
  const sortedYMs = filtered.map(m => m.ym).filter(Boolean).sort();
  const spanMonths = sortedYMs.length
    ? buildContinuousYMs(sortedYMs[0], sortedYMs[sortedYMs.length - 1])
    : [];
  const denomMonths = Math.max(1, spanMonths.length);

  document.getElementById('ex-summary').textContent =
    `Total ${fTipus}: ${fmtEur(totalMag, 0, disc)} · Mitjana període (${denomMonths}m): ${fmtEur(totalMag / denomMonths, 0, disc)}/mes · ${filtered.length} movs`;

  renderExplorerChart(filtered, posVal, spanMonths, barPeriod, cumMode, stack);
  renderExplorerGroupedList(filtered, posVal, totalMag, denomMonths, fArea, fGrup, fCat, disc);
}

function renderExplorerChart(filtered, posVal, spanMonths, barPeriod, cumMode, stack) {
  const isArea = chartKind === 'area';
  const useAnnualBuckets = !isArea && barPeriod === 'anual';

  let buckets = [];
  if (useAnnualBuckets) {
    buckets = [...new Set(filtered.map(m => String(m.any)))].sort();
  } else {
    buckets = spanMonths;
  }

  // Determina les sèries (Top 9 + 'Altres' perquè les àrees/columnes apilades sumin el 100% del total)
  let topSet = null;
  let seriesKeys = ['Total'];
  if (stack !== 'total') {
    const volByKey = {};
    filtered.forEach(m => {
      const k = extractSeriesKey(m, stack);
      volByKey[k] = (volByKey[k] || 0) + posVal(m);
    });
    const orderedKeys = Object.keys(volByKey).sort((a, b) => volByKey[b] - volByKey[a]);
    if (orderedKeys.length > 10) {
      const top9 = orderedKeys.slice(0, 9);
      topSet = new Set(top9);
      seriesKeys = [...top9, 'Altres'];
    } else {
      seriesKeys = orderedKeys.length ? orderedKeys : ['Total'];
    }
  }

  // Pre-agrega per bucket i sèrie en una sola passada O(N)
  const matrix = {};
  seriesKeys.forEach(sk => { matrix[sk] = {}; });

  filtered.forEach(m => {
    const b = useAnnualBuckets ? String(m.any) : m.ym;
    let sk = 'Total';
    if (stack !== 'total') {
      const rawK = extractSeriesKey(m, stack);
      sk = (topSet && !topSet.has(rawK)) ? 'Altres' : rawK;
    }
    if (matrix[sk]) {
      matrix[sk][b] = (matrix[sk][b] || 0) + posVal(m);
    }
  });

  const isStacked = stack !== 'total' || isArea;

  const datasets = seriesKeys.map((sk, idx) => {
    let run = 0;
    let prevYr = '';
    const data = buckets.map(b => {
      if (isArea && cumMode === 'ytd') {
        const yr = b.slice(0, 4);
        if (yr !== prevYr) { run = 0; prevYr = yr; }
      }
      const val = matrix[sk]?.[b] || 0;
      if (isArea) {
        run += val;
        return Math.max(0, Math.round(run));
      }
      return Math.max(0, Math.round(val));
    });

    const col = sk === 'Altres' ? '#64748b' : PALETTE[idx % PALETTE.length];
    return {
      label: sk,
      data,
      backgroundColor: isArea ? (col + '45') : col,
      borderColor: col,
      fill: isArea ? (idx === 0 ? 'origin' : '-1') : false,
      borderWidth: isArea ? 2 : 0,
      borderRadius: isArea ? 0 : 4,
      pointRadius: isArea ? (buckets.length > 36 ? 0 : 2) : 0,
      pointHitRadius: 8,
      tension: isArea ? 0.2 : 0
    };
  });

  H.drawChart('chart-exp', {
    type: isArea ? 'line' : 'bar',
    data: { labels: buckets, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          stacked: isStacked,
          ticks: { maxTicksLimit: 14 }
        },
        y: {
          stacked: isStacked,
          min: 0
        }
      }
    }
  });
}

function renderExplorerGroupedList(filtered, posVal, totalMag, denomMonths, fArea, fGrup, fCat, disc) {
  const box = document.getElementById('ex-movs-box');
  let mode = document.getElementById('ex-list-group').value;

  if (mode === 'auto') {
    if (fCat) mode = 'concepte';
    else if (fGrup) mode = 'cat';
    else if (fArea) mode = 'grup';
    else mode = 'grup';
  }

  const titleEl = document.getElementById('ex-list-title');
  const axisLabels = {
    area: 'Àrees', grup: 'Grups', cat: 'Categories',
    concepte: 'Conceptes', proj: 'Projectes', any: 'Anys', movs: 'Moviments'
  };
  if (titleEl) {
    titleEl.textContent = `📋 Desglossament per ${axisLabels[mode] || 'Grups'} (${filtered.length} moviments)`;
  }

  if (!filtered.length) {
    box.innerHTML = `<div class="kpi-lbl" style="padding:12px 4px;">Cap moviment coincideix amb els filtres seleccionats.</div>`;
    return;
  }

  if (mode === 'movs') {
    const sortedRecent = filtered
      .slice()
      .sort((a, b) => b.dVal.localeCompare(a.dVal) || (b.id - a.id))
      .slice(0, 250);
    box.innerHTML = renderMovementsBlock(sortedRecent, disc) +
      (filtered.length > 250 ? `<div class="kpi-lbl" style="margin-top:8px;">Mostrant els 250 més recents de ${filtered.length}. Obre el «Panell d'anàlisi ↗» per paginar-los tots.</div>` : '');
    return;
  }

  const groups = {};
  filtered.forEach(m => {
    let key = '';
    let label = '';
    let icon = '';
    if (mode === 'area') {
      key = m.area || 'Sense àrea'; label = key; icon = getLevelIcon(S.model, 'area', key);
    } else if (mode === 'grup') {
      key = m.grup || 'Sense grup'; label = key; icon = getLevelIcon(S.model, 'grup', key);
    } else if (mode === 'cat') {
      key = m.cat || 'Sense categoria'; label = key; icon = m.icona || getLevelIcon(S.model, 'cat', key);
    } else if (mode === 'concepte') {
      const raw = (m.concepte || '').trim() || '(Sense concepte)';
      key = normKey(raw); label = raw; icon = '🏪';
    } else if (mode === 'proj') {
      key = m.proj || '(Sense projecte)'; label = key; icon = getLevelIcon(S.model, 'proj', m.proj);
    } else {
      key = String(m.any); label = key; icon = '📅';
    }

    if (!groups[key]) groups[key] = { key, label, icon, sum: 0, movs: [], labelVotes: {} };
    groups[key].sum += posVal(m);
    groups[key].movs.push(m);
    groups[key].labelVotes[label] = (groups[key].labelVotes[label] || 0) + 1;
  });

  const rows = Object.values(groups).map(g => {
    if (mode === 'concepte') {
      let best = g.label, bestC = -1;
      Object.entries(g.labelVotes).forEach(([l, c]) => { if (c > bestC) { bestC = c; best = l; } });
      g.label = best;
    }
    return g;
  });

  if (mode === 'any') rows.sort((a, b) => b.key.localeCompare(a.key));
  else rows.sort((a, b) => b.sum - a.sum);

  const maxVal = Math.max(...rows.map(r => Math.abs(r.sum)), 1);

  const html = rows.map((g, idx) => {
    const isExp = expandedGroupKeys.has(g.key);
    const pct = totalMag > 0 ? ((Math.max(0, g.sum) / totalMag) * 100).toFixed(1).replace('.', ',') + '%' : '—';
    const wPct = Math.max(2, Math.min(100, Math.round((Math.abs(g.sum) / maxVal) * 100)));
    const avgM = g.sum / denomMonths;
    const dKey = H.registerDrill(`Explorador · ${g.label}`, g.movs.map(x => x.id));

    let subHtml = '';
    if (isExp) {
      if (mode === 'area' || mode === 'grup') {
        const subMode = mode === 'area' ? 'grup' : 'cat';
        const subBuckets = {};
        g.movs.forEach(m => {
          const sk = subMode === 'grup' ? (m.grup || 'Sense grup') : (m.cat || 'Sense categoria');
          const sico = subMode === 'grup' ? getLevelIcon(S.model, 'grup', sk) : (m.icona || getLevelIcon(S.model, 'cat', sk));
          if (!subBuckets[sk]) subBuckets[sk] = { sk, sico, sum: 0, ids: [] };
          subBuckets[sk].sum += posVal(m);
          subBuckets[sk].ids.push(m.id);
        });
        const subList = Object.values(subBuckets).sort((a, b) => b.sum - a.sum);
        subHtml = `
          <div class="ex-sublist">
            ${subList.map(sb => {
              const sdKey = H.registerDrill(`${g.label} › ${sb.sk}`, sb.ids);
              const sPct = g.sum > 0 ? ((Math.max(0, sb.sum) / g.sum) * 100).toFixed(0) + '%' : '';
              return `
                <div class="ex-subrow clickable" data-drill="${sdKey}">
                  <span class="ex-subname">${esc(sb.sico)} <b>${esc(sb.sk)}</b> <span class="kpi-lbl" style="display:inline;">(${sb.ids.length} · ${sPct})</span></span>
                  <span class="ex-subnums">${fmtEur(sb.sum / denomMonths, 0, disc)}/m · <b>${fmtEur(sb.sum, 0, disc)}</b> ↗</span>
                </div>
              `;
            }).join('')}
          </div>
        `;
      } else {
        const recent = g.movs.slice().sort((a, b) => b.dVal.localeCompare(a.dVal)).slice(0, 12);
        subHtml = `
          <div class="ex-sublist">
            ${renderMovementsBlock(recent, disc)}
            ${g.movs.length > 12 ? `<button type="button" class="btn-soft" style="margin-top:8px;width:100%;" data-drill="${dKey}">Inspecciona els ${g.movs.length} moviments al panell ↗</button>` : ''}
          </div>
        `;
      }
    }

    return `
      <div class="ex-group-card ${isExp ? 'open' : ''}">
        <div class="ex-group-hdr" data-ex-toggle="${idx}">
          <div class="ex-group-left">
            <span class="ex-chev">${isExp ? '▾' : '▸'}</span>
            <span>${esc(g.icon)}</span>
            <b class="ex-group-name">${esc(g.label)}</b>
            <span class="badge">${g.movs.length}</span>
          </div>
          <div class="ex-group-right">
            <span class="ex-avg-lbl">${fmtEur(avgM, 0, disc)}/m</span>
            <span class="badge">${pct}</span>
            <b class="ex-tot-val">${fmtEur(g.sum, 0, disc)}</b>
            <button type="button" class="icon-btn btn-xs" data-drill="${dKey}" title="Obre al panell de detall">↗</button>
          </div>
        </div>
        <div class="prog-wrap" style="height:5px;margin-top:6px;">
          <div class="prog-bar" style="width:${wPct}%;background:var(--accent);"></div>
        </div>
        ${subHtml}
      </div>
    `;
  }).join('');

  box.innerHTML = html;

  box.querySelectorAll('[data-ex-toggle]').forEach(hdr => {
    hdr.addEventListener('click', (e) => {
      if (e.target.closest('[data-drill]')) return;
      const g = rows[Number(hdr.dataset.exToggle)];
      if (!g) return;
      if (expandedGroupKeys.has(g.key)) expandedGroupKeys.delete(g.key);
      else expandedGroupKeys.add(g.key);
      renderExplorerGroupedList(filtered, posVal, totalMag, denomMonths, fArea, fGrup, fCat, disc);
    });
  });
}
