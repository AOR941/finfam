/**
 * FINANCES FAMILIARS v0.3 — js/tab-comparatives.js
 * Pestanya 3 (Comparatives): Cost de vida mensual recent (€/mes sobre mesos tancats),
 * Rànquing visual cara a cara (Despeses i Ingressos) amb Bullet Bars, imports visibles, icones i referència a 3 anys,
 * Gràfica evolutiva interactiva ("Cursa d'anys" vs 3 anys / "Últims 18 mesos"), Taula €/mes, Sèries i Fix 12m.
 */

import {
  MESOS, PALETTE, esc, fmtEur, fmtPct, infoTip, normKey,
  movsByProc, getBudgetForYear, isAnnualBag, getLevelIcon, getClosedMonthsWindow
} from './engine.js';

let S = null;
let H = null;
let compView = 'visual'; // 'visual' | 'table'
let compScope = 'ytd';   // 'ytd' | 'month'
let compTblMode = 'avg'; // 'avg' | 'tot'
let showAllExpBars = false;
let showAllIncBars = false;
let evoFocus = { tipus: 'Despesa', key: '' };

export function initTabComparatives(state, helpers) {
  S = state;
  H = helpers;

  ['comp-tipus', 'comp-level', 'comp-ext', 'comp-serie', 'comp-tbl-mode'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (id === 'comp-level') {
        evoFocus.key = '';
        showAllExpBars = false;
        showAllIncBars = false;
      }
      if (id === 'comp-tbl-mode') {
        compTblMode = document.getElementById('comp-tbl-mode').value;
      }
      renderComparatives();
    });
  });

  document.querySelectorAll('[data-comp-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      compView = btn.dataset.compView;
      document.querySelectorAll('[data-comp-view]').forEach(b => {
        b.classList.toggle('active', b.dataset.compView === compView);
      });
      document.getElementById('comp-visual-wrap').classList.toggle('hidden', compView !== 'visual');
      document.getElementById('comp-table-wrap').classList.toggle('hidden', compView !== 'table');
      document.getElementById('comp-scope-pills').classList.toggle('hidden', compView !== 'visual');
      document.getElementById('comp-table-ctrls').classList.toggle('hidden', compView !== 'table');
      renderComparatives();
    });
  });

  document.querySelectorAll('[data-comp-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      compScope = btn.dataset.compScope;
      document.querySelectorAll('[data-comp-scope]').forEach(b => {
        b.classList.toggle('active', b.dataset.compScope === compScope);
      });
      renderComparatives();
    });
  });
}

export function setupComparativesControls() {
  if (!S?.model) return;
  const selT = document.getElementById('comp-tipus');
  const prevVal = selT.value;
  const list = S.model.tipusList.filter(t => !normKey(t).startsWith('traspas'));
  selT.innerHTML = list.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  if (list.includes(prevVal)) selT.value = prevVal;
  else if (list.includes('Despesa')) selT.value = 'Despesa';

  const seriesSet = new Set();
  (S.model.projectes || []).forEach(p => { if (p.serie) seriesSet.add(p.serie); });
  const selS = document.getElementById('comp-serie');
  const sArr = Array.from(seriesSet);
  const prevS = selS.value;
  selS.innerHTML = sArr.length
    ? sArr.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')
    : '<option value="">Cap sèrie</option>';
  if (sArr.includes(prevS)) selS.value = prevS;
}

function getItemKey(m, lvl) {
  if (lvl === 'area') return m.area || 'Sense àrea';
  if (lvl === 'cat') return m.cat || 'Sense categoria';
  return m.grup || 'Sense grup';
}

export function renderComparatives() {
  if (!S?.model) return;
  const disc = S.discreet;
  const selTipus = document.getElementById('comp-tipus');
  if (!selTipus.options.length) setupComparativesControls();

  const lvl = document.getElementById('comp-level').value;
  const incExt = document.getElementById('comp-ext').checked;

  const w12 = getClosedMonthsWindow(S.model, S.year, S.month, 12);
  const w6  = getClosedMonthsWindow(S.model, S.year, S.month, 6);
  const w3  = getClosedMonthsWindow(S.model, S.year, S.month, 3);

  renderCostOfLivingKPIs(w12, w6, w3, incExt, disc);

  if (compView === 'visual') {
    renderVisualComparison(lvl, incExt, w12, disc);
  } else {
    renderTableComparison(lvl, incExt, w12, w6, w3, disc);
  }

  renderProjectSeriesChart();
  renderFixed12Matrix(disc);
}

/* ======================== 1. COST DE VIDA MENSUAL (€/MES) ======================== */

function renderCostOfLivingKPIs(w12, w6, w3, incExt, disc) {
  const bud = getBudgetForYear(S.model, S.year);
  const bagKeys = new Set(
    bud.rows.filter(isAnnualBag).map(r => `${r.grup}||${r.estructura}`)
  );

  const ms = movsByProc(S.model, S.proc).filter(m => incExt || m.exc !== 'Extraordinari');

  let exp12 = 0, fix12 = 0, var12 = 0, bag12 = 0;
  let exp6 = 0, exp3 = 0, inc12 = 0, tr12 = 0, expPrevYr = 0;
  const ids12 = [], ids6 = [], ids3 = [], idsBal12 = [];

  ms.forEach(m => {
    const tNorm = normKey(m.tipus);
    if (tNorm === 'despesa') {
      const mag = -m.imp;
      if (m.any === S.year - 1) expPrevYr += mag;
      if (w12.ymSet.has(m.ym)) {
        exp12 += mag;
        ids12.push(m.id);
        idsBal12.push(m.id);
        if (m.exc === 'Imprevist' || bagKeys.has(`${m.grup}||${m.estr}`)) bag12 += mag;
        else if (m.estr === 'Fix') fix12 += mag;
        else var12 += mag;
      }
      if (w6.ymSet.has(m.ym)) { exp6 += mag; ids6.push(m.id); }
      if (w3.ymSet.has(m.ym)) { exp3 += mag; ids3.push(m.id); }
    } else if (tNorm === 'ingres') {
      if (w12.ymSet.has(m.ym)) {
        inc12 += m.imp;
        idsBal12.push(m.id);
      }
    } else if (tNorm === 'traspas comu' && S.proc !== 'Tots') {
      if (w12.ymSet.has(m.ym)) {
        tr12 += m.imp;
        idsBal12.push(m.id);
      }
    }
  });

  const avg12 = exp12 / 12;
  const avg6  = exp6 / 6;
  const avg3  = exp3 / 3;
  const avgPrevYr = expPrevYr / 12;
  const incAvg12 = inc12 / 12;
  const savAvg12 = incAvg12 - avg12 + (S.proc !== 'Tots' ? (tr12 / 12) : 0);
  const savPct = incAvg12 > 0 ? Math.round((savAvg12 / incAvg12) * 100) : 0;

  const diff3 = avg3 - avg12;
  const pct3 = avg12 > 0 ? fmtPct((diff3 / avg12) * 100) : '—';
  const diff6 = avg6 - avg12;
  const pct6 = avg12 > 0 ? fmtPct((diff6 / avg12) * 100) : '—';

  const d12  = H.registerDrill(`Cost de vida 12m (${w12.rangeLabel})`, ids12);
  const d3   = H.registerDrill(`Despesa últims 3m (${w3.rangeLabel})`, ids3);
  const d6   = H.registerDrill(`Despesa últims 6m (${w6.rangeLabel})`, ids6);
  const dBal = H.registerDrill(`Balanç 12m (${w12.rangeLabel})`, idsBal12);

  document.getElementById('comp-kpis').innerHTML = `
    <div class="card kpi-card" data-drill="${d12}">
      <div class="kpi-lbl">
        <span>Cost de vida mitjà (12m)</span>
        ${infoTip(`Mitjana mensual sobre els últims 12 mesos tancats (${w12.rangeLabel}). Desglossa el cost fix, el variable quotidià i les bosses/imprevistos prorratejats.`)}
      </div>
      <div class="kpi-val">${fmtEur(avg12, 0, disc)}<span class="kpi-unit">/m</span></div>
      <div class="kpi-sub">
        <span>Fix ${fmtEur(fix12 / 12, 0, disc)} · Var ${fmtEur(var12 / 12, 0, disc)}</span>
        <span>Bosses ${fmtEur(bag12 / 12, 0, disc)}</span>
      </div>
    </div>

    <div class="card kpi-card ${diff3 <= 0 ? 'kpi-pos' : 'kpi-neg'}" data-drill="${d3}">
      <div class="kpi-lbl">
        <span>Pols recent (Últims 3m)</span>
        ${infoTip(`Despesa mensual mitjana dels últims 3 mesos tancats (${w3.rangeLabel}) comparada amb la mitjana de 12 mesos.`)}
      </div>
      <div class="kpi-val">${fmtEur(avg3, 0, disc)}<span class="kpi-unit">/m</span></div>
      <div class="kpi-sub">
        <span class="${diff3 <= 0 ? 'pos' : 'neg'}"><b>${!disc && diff3 > 0 ? '+' : ''}${fmtEur(diff3, 0, disc)}/m</b> (${pct3})</span>
        <span>vs 12m</span>
      </div>
    </div>

    <div class="card kpi-card ${diff6 <= 0 ? 'kpi-pos' : 'kpi-neg'}" data-drill="${d6}">
      <div class="kpi-lbl">
        <span>Mitjana semestral (6m)</span>
        ${infoTip(`Despesa mensual mitjana dels últims 6 mesos tancats (${w6.rangeLabel}) comparada amb 12m i amb la mitjana de l'any ${S.year - 1}.`)}
      </div>
      <div class="kpi-val">${fmtEur(avg6, 0, disc)}<span class="kpi-unit">/m</span></div>
      <div class="kpi-sub">
        <span class="${diff6 <= 0 ? 'pos' : 'neg'}"><b>${pct6}</b> vs 12m</span>
        <span>${S.year - 1}: ${fmtEur(avgPrevYr, 0, disc)}/m</span>
      </div>
    </div>

    <div class="card kpi-card ${savAvg12 >= 0 ? 'kpi-pos' : 'kpi-neg'}" data-drill="${dBal}">
      <div class="kpi-lbl">
        <span>Estalvi mensual mitjà (12m)</span>
        ${infoTip(`Ingressos mitjans mensuals menys Cost de vida mitjà durant els últims 12 mesos tancats (${w12.rangeLabel}).`)}
      </div>
      <div class="kpi-val ${savAvg12 >= 0 ? 'pos' : 'neg'}">${!disc && savAvg12 > 0 ? '+' : ''}${fmtEur(savAvg12, 0, disc)}<span class="kpi-unit">/m</span></div>
      <div class="kpi-sub">
        <span>Ing: ${fmtEur(incAvg12, 0, disc)}/m</span>
        <span>Taxa: <b>${savPct}%</b></span>
      </div>
    </div>
  `;
}

/* ======================== 2. VISTA VISUAL (BULLET BARS + CURSA D'ANYS) ======================== */

function renderVisualComparison(lvl, incExt, w12, disc) {
  const refYears = [S.year - 1, S.year - 2, S.year - 3].filter(y => S.model.years.includes(y));
  const ms = movsByProc(S.model, S.proc).filter(m => incExt || m.exc !== 'Extraordinari');
  const isYTD = compScope === 'ytd';
  const periodTitle = isYTD ? `Gen–${MESOS[S.month - 1]} ${S.year}` : `${MESOS[S.month - 1]} ${S.year}`;
  const refLabel = isYTD
    ? (refYears.length ? `mitjana Gen–${MESOS[S.month - 1]} (${refYears.join('/')})` : 'sense anys previs')
    : `mitjana 12m tancats`;

  const buildRanking = (targetTipusNorm, isIncomeSide) => {
    const map = {};
    ms.forEach(m => {
      if (normKey(m.tipus) !== targetTipusNorm) return;
      const k = getItemKey(m, lvl);
      if (!map[k]) {
        map[k] = {
          key: k,
          icon: lvl === 'cat' ? (m.icona || getLevelIcon(S.model, 'cat', k)) : getLevelIcon(S.model, lvl, k),
          curr: 0,
          sum12m: 0,
          byRefYTD: {},
          byRefMo: {},
          idsCurr: []
        };
      }
      const mag = isIncomeSide ? m.imp : -m.imp;

      if (isYTD) {
        if (m.any === S.year && m.mes <= S.month) {
          map[k].curr += mag;
          map[k].idsCurr.push(m.id);
        } else if (refYears.includes(m.any) && m.mes <= S.month) {
          map[k].byRefYTD[m.any] = (map[k].byRefYTD[m.any] || 0) + mag;
        }
      } else {
        if (m.any === S.year && m.mes === S.month) {
          map[k].curr += mag;
          map[k].idsCurr.push(m.id);
        }
        if (w12.ymSet.has(m.ym)) {
          map[k].sum12m += mag;
        }
        if (refYears.includes(m.any) && m.mes === S.month) {
          map[k].byRefMo[m.any] = (map[k].byRefMo[m.any] || 0) + mag;
        }
      }
    });

    const items = Object.values(map).map(it => {
      const ref = isYTD
        ? (refYears.length ? refYears.reduce((s, ry) => s + (it.byRefYTD[ry] || 0), 0) / refYears.length : 0)
        : (it.sum12m / 12);
      return { ...it, ref };
    }).filter(it => Math.abs(it.curr) >= 0.5 || Math.abs(it.ref) >= 0.5);

    items.sort((a, b) => (b.curr - a.curr) || (b.ref - a.ref));
    return items;
  };

  const expItems = buildRanking('despesa', false);
  const incItems = buildRanking('ingres', true);

  const renderColumnHtml = (items, sideTitle, tipusLabel, isIncomeSide, showAllFlag, toggleBtnId) => {
    const totCurr = items.reduce((s, i) => s + i.curr, 0);
    const totRef = items.reduce((s, i) => s + i.ref, 0);
    const totDiffPct = totRef > 0 ? ((totCurr - totRef) / totRef) * 100 : null;
    const totGood = totDiffPct === null ? true : (isIncomeSide ? totDiffPct >= 0 : totDiffPct <= 0);

    const visible = showAllFlag ? items : items.slice(0, 9);
    const hiddenCount = items.length - visible.length;
    const maxScale = Math.max(...items.map(i => Math.max(i.curr, i.ref)), 1);

    const rowsHtml = visible.map(it => {
      const wCurr = Math.max(0, Math.min(100, (it.curr / maxScale) * 100));
      const wRef  = Math.max(0, Math.min(100, (it.ref / maxScale) * 100));
      const diff = it.curr - it.ref;
      const pct = it.ref > 1 ? ((diff / it.ref) * 100) : null;
      const isGood = pct === null ? true : (isIncomeSide ? diff >= 0 : diff <= 0);
      const isFocused = evoFocus.tipus === tipusLabel && evoFocus.key === it.key;

      const refBreakdown = refYears.length
        ? refYears.map(ry => `${ry}: ${fmtEur(isYTD ? (it.byRefYTD[ry] || 0) : (it.byRefMo[ry] || 0), 0, disc)}`).join(' · ')
        : '';
      const tipText = `${it.key} (${periodTitle}): ${fmtEur(it.curr, 0, disc)} | Ref. (${refLabel}): ${fmtEur(it.ref, 0, disc)}${refBreakdown ? ' | ' + refBreakdown : ''}`;

      const dKey = H.registerDrill(`${it.key} (${periodTitle})`, it.idsCurr);
      const barColor = isIncomeSide
        ? 'var(--green)'
        : (pct !== null && diff > it.ref * 0.12 ? 'var(--red)' : 'var(--accent)');

      return `
        <div class="bbar-row ${isFocused ? 'focused' : ''}" data-focus-tipus="${tipusLabel}" data-focus-key="${esc(it.key)}" data-hover-tip="${esc(tipText)}">
          <div class="bbar-top">
            <span class="bbar-name">
              <span>${esc(it.icon)}</span>
              <b>${esc(it.key)}</b>
            </span>
            <span class="bbar-nums">
              <b>${fmtEur(it.curr, 0, disc)}</b>
              <span class="bbar-pct ${pct === null ? '' : (isGood ? 'pos-pill' : 'neg-pill')}">
                ${pct === null ? 'nou' : fmtPct(pct)}
              </span>
              <button type="button" class="icon-btn btn-xs" data-drill="${dKey}" title="Obre els moviments al panell">↗</button>
            </span>
          </div>
          <div class="bbar-track">
            <div class="bbar-ghost" style="width:${wRef.toFixed(1)}%"></div>
            <div class="bbar-fill" style="width:${wCurr.toFixed(1)}%;background:${barColor}"></div>
            ${it.ref > 0.5 ? `<div class="bbar-tick" style="left:${Math.min(99.2, wRef).toFixed(1)}%"></div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="bbar-col">
        <div class="bbar-col-hdr">
          <div>
            <div class="bbar-col-title">${sideTitle}</div>
            <div class="kpi-lbl">Barra: ${esc(periodTitle)} · Marca <b>|</b>: ${esc(refLabel)}</div>
          </div>
          <div style="text-align:right;font-variant-numeric:tabular-nums;">
            <div style="font-weight:800;font-size:15px;">${fmtEur(totCurr, 0, disc)}</div>
            <div class="kpi-lbl ${totDiffPct === null ? '' : (totGood ? 'pos' : 'neg')}">
              Ref: ${fmtEur(totRef, 0, disc)} ${totDiffPct !== null ? `(${fmtPct(totDiffPct)})` : ''}
            </div>
          </div>
        </div>
        <div>${rowsHtml || '<div class="kpi-lbl" style="padding:10px 0;">Cap moviment registrat en aquest període.</div>'}</div>
        ${items.length > 9 ? `
          <button type="button" class="btn-soft" id="${toggleBtnId}" style="width:100%;margin-top:6px;">
            ${showAllFlag ? 'Mostra només Top 9' : `Mostra totes (${hiddenCount} més)`}
          </button>
        ` : ''}
      </div>
    `;
  };

  const container = document.getElementById('comp-visual-bars');
  container.innerHTML =
    renderColumnHtml(expItems, '💸 Principals Despeses', 'Despesa', false, showAllExpBars, 'btn-more-exp-bars') +
    renderColumnHtml(incItems, '💰 Principals Ingressos', 'Ingrés', true, showAllIncBars, 'btn-more-inc-bars');

  container.querySelector('#btn-more-exp-bars')?.addEventListener('click', () => {
    showAllExpBars = !showAllExpBars;
    renderVisualComparison(lvl, incExt, w12, disc);
  });
  container.querySelector('#btn-more-inc-bars')?.addEventListener('click', () => {
    showAllIncBars = !showAllIncBars;
    renderVisualComparison(lvl, incExt, w12, disc);
  });

  container.querySelectorAll('[data-focus-key]').forEach(rowEl => {
    rowEl.addEventListener('click', (e) => {
      if (e.target.closest('[data-drill]')) return;
      const t = rowEl.dataset.focusTipus;
      const k = rowEl.dataset.focusKey;
      if (evoFocus.tipus === t && evoFocus.key === k) {
        evoFocus.key = '';
      } else {
        evoFocus = { tipus: t, key: k };
      }
      renderVisualComparison(lvl, incExt, w12, disc);
    });
  });

  renderEvolutionChart(ms, lvl, refYears, isYTD);
}

function renderEvolutionChart(ms, lvl, refYears, isYTD) {
  const isInc = normKey(evoFocus.tipus) === 'ingres';
  const targetNorm = isInc ? 'ingres' : 'despesa';
  const focusIco = evoFocus.key ? getLevelIcon(S.model, lvl, evoFocus.key) : (isInc ? '💰' : '💸');
  const focusTitle = evoFocus.key ? `${focusIco} ${evoFocus.key}` : `Total ${isInc ? 'Ingressos' : 'Despeses'}`;

  const hdrBox = document.getElementById('comp-evo-hdr');
  hdrBox.innerHTML = `
    <div class="card-title">
      ${isYTD ? '📈 Cursa anual acumulada (Gen–Des):' : '📊 Evolució últims 18 mesos:'}
      <span style="color:var(--accent);">${esc(focusTitle)}</span>
    </div>
    <div class="chk-group">
      ${evoFocus.key
        ? `<button type="button" class="btn-soft" id="btn-reset-evo-focus">✕ Torna al Total</button>`
        : `
          <div class="seg-pills">
            <button type="button" class="seg-btn ${!isInc ? 'active' : ''}" data-evo-tipus="Despesa">💸 Despeses</button>
            <button type="button" class="seg-btn ${isInc ? 'active' : ''}" data-evo-tipus="Ingrés">💰 Ingressos</button>
          </div>
        `}
    </div>
  `;

  hdrBox.querySelector('#btn-reset-evo-focus')?.addEventListener('click', () => {
    evoFocus.key = '';
    renderComparatives();
  });
  hdrBox.querySelectorAll('[data-evo-tipus]').forEach(btn => {
    btn.addEventListener('click', () => {
      evoFocus = { tipus: btn.dataset.evoTipus, key: '' };
      renderComparatives();
    });
  });

  const matching = ms.filter(m =>
    normKey(m.tipus) === targetNorm &&
    (!evoFocus.key || getItemKey(m, lvl) === evoFocus.key)
  );
  const magOf = (m) => (isInc ? m.imp : -m.imp);

  if (isYTD) {
    const yearsToCollect = [S.year, ...refYears];
    const byYrMo = {};
    yearsToCollect.forEach(y => { byYrMo[y] = Array(12).fill(0); });

    matching.forEach(m => {
      if (byYrMo[m.any]) {
        byYrMo[m.any][m.mes - 1] += magOf(m);
      }
    });

    const todayYr = parseInt(S.model.today.slice(0, 4), 10);
    const todayMo = parseInt(S.model.today.slice(5, 7), 10);
    const cutoffMo = S.year === todayYr ? Math.max(S.month, todayMo) : 12;

    let runCurr = 0;
    const currCum = byYrMo[S.year].map((v, i) => {
      if (S.year > todayYr || i + 1 > cutoffMo) return null;
      runCurr += v;
      return Math.max(0, Math.round(runCurr));
    });

    const primaryColor = isInc ? '#15803d' : '#0f766e';
    const datasets = [{
      label: `${S.year}`,
      data: currCum,
      borderColor: primaryColor,
      backgroundColor: isInc ? 'rgba(21, 128, 61, 0.12)' : 'rgba(15, 118, 110, 0.12)',
      fill: 'origin',
      borderWidth: 3,
      pointRadius: 2.5,
      tension: 0.18
    }];

    if (refYears.length > 0) {
      const refCums = {};
      refYears.forEach(ry => {
        let r = 0;
        refCums[ry] = byYrMo[ry].map(v => {
          r += v;
          return Math.max(0, Math.round(r));
        });
      });

      const avg3Cum = Array.from({ length: 12 }, (_, i) =>
        Math.round(refYears.reduce((s, ry) => s + refCums[ry][i], 0) / refYears.length)
      );

      datasets.push({
        label: `Mitjana (${refYears.join('/')})`,
        data: avg3Cum,
        borderColor: '#d97706',
        borderDash: [6, 4],
        borderWidth: 2.2,
        pointRadius: 0,
        fill: false,
        tension: 0.18
      });

      const refPalette = ['#3b82f6', '#8b5cf6', '#94a3b8'];
      refYears.forEach((ry, idx) => {
        datasets.push({
          label: `${ry}`,
          data: refCums[ry],
          borderColor: refPalette[idx % refPalette.length],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false,
          tension: 0.18
        });
      });
    }

    H.drawChart('chart-comp-evo', {
      type: 'line',
      data: { labels: MESOS, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: { y: { min: 0 } }
      }
    });
  } else {
    // Pols mensual dels últims 18 mesos + línia de mitjana 12m tancats
    const yms18 = [];
    let cy = S.year, cm = S.month;
    for (let i = 0; i < 18; i++) {
      yms18.unshift(`${cy}-${String(cm).padStart(2, '0')}`);
      cm--;
      if (cm <= 0) { cm = 12; cy--; }
    }
    const byYM = {};
    matching.forEach(m => { byYM[m.ym] = (byYM[m.ym] || 0) + magOf(m); });

    const selYM = `${S.year}-${String(S.month).padStart(2, '0')}`;
    const yoyYM = `${S.year - 1}-${String(S.month).padStart(2, '0')}`;

    const w12 = getClosedMonthsWindow(S.model, S.year, S.month, 12);
    const avg12Line = w12.yms.reduce((s, ym) => s + (byYM[ym] || 0), 0) / 12;

    const barColors = yms18.map(ym => {
      if (ym === selYM) return isInc ? '#15803d' : '#0f766e';
      if (ym === yoyYM) return '#2563eb';
      return 'rgba(100, 116, 139, 0.38)';
    });

    H.drawChart('chart-comp-evo', {
      type: 'bar',
      data: {
        labels: yms18.map(ym => `${MESOS[parseInt(ym.slice(5, 7), 10) - 1]} ${ym.slice(2, 4)}`),
        datasets: [
          {
            type: 'line',
            label: 'Mitjana 12m tancats',
            data: Array(18).fill(Math.max(0, Math.round(avg12Line))),
            borderColor: '#d97706',
            borderDash: [5, 4],
            borderWidth: 2,
            pointRadius: 0,
            fill: false
          },
          {
            type: 'bar',
            label: focusTitle,
            data: yms18.map(ym => Math.max(0, Math.round(byYM[ym] || 0))),
            backgroundColor: barColors,
            borderRadius: 5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { min: 0 } }
      }
    });
  }
}

/* ======================== 3. TAULA COMPARATIVA EN €/MES O TOTALS ======================== */

function renderTableComparison(lvl, incExt, w12, w6, w3, disc) {
  const fTipus = document.getElementById('comp-tipus').value || 'Despesa';
  const isIncomeLike = normKey(fTipus) === 'ingres';
  const refYears = [S.year - 1, S.year - 2, S.year - 3].filter(y => S.model.years.includes(y));

  const ms = movsByProc(S.model, S.proc).filter(m =>
    m.tipus === fTipus && (incExt || m.exc !== 'Extraordinari')
  );

  const agg = {};
  ms.forEach(m => {
    const k = getItemKey(m, lvl);
    if (!agg[k]) {
      agg[k] = {
        icon: lvl === 'cat' ? (m.icona || getLevelIcon(S.model, 'cat', k)) : getLevelIcon(S.model, lvl, k),
        mCurr: 0, s3: 0, s6: 0, s12: 0, yPrevFull: 0, yPrev2Full: 0,
        ytdCurr: 0, ytdByRef: {},
        ids12: [], idsYTD: []
      };
    }
    const v = isIncomeLike ? m.imp : -m.imp;
    if (m.any === S.year && m.mes === S.month) agg[k].mCurr += v;
    if (w3.ymSet.has(m.ym)) agg[k].s3 += v;
    if (w6.ymSet.has(m.ym)) agg[k].s6 += v;
    if (w12.ymSet.has(m.ym)) { agg[k].s12 += v; agg[k].ids12.push(m.id); }
    if (m.any === S.year - 1) agg[k].yPrevFull += v;
    if (m.any === S.year - 2) agg[k].yPrev2Full += v;
    if (m.any === S.year && m.mes <= S.month) { agg[k].ytdCurr += v; agg[k].idsYTD.push(m.id); }
    if (refYears.includes(m.any) && m.mes <= S.month) {
      agg[k].ytdByRef[m.any] = (agg[k].ytdByRef[m.any] || 0) + v;
    }
  });

  const lvlTitle = lvl === 'area' ? 'Àrea' : (lvl === 'grup' ? 'Grup' : 'Categoria');

  if (compTblMode === 'avg') {
    const entries = Object.entries(agg)
      .filter(([, v]) => Math.abs(v.s12) >= 1 || Math.abs(v.mCurr) >= 1 || Math.abs(v.yPrevFull) >= 1)
      .sort((a, b) => (b[1].s12 - a[1].s12) || (b[1].mCurr - a[1].mCurr));

    let tM = 0, t3 = 0, t6 = 0, t12 = 0, tPrev = 0;

    let html = `<table><thead><tr>
      <th>${lvlTitle}</th>
      <th class="num">${MESOS[S.month - 1]} ${S.year}</th>
      <th class="num">Mitjana 3m</th>
      <th class="num">Mitjana 6m</th>
      <th class="num">Mitjana 12m</th>
      <th class="num">Mitjana ${S.year - 1}</th>
      <th class="num">Tendència (3m vs 12m)</th>
    </tr></thead><tbody>`;

    entries.forEach(([k, v]) => {
      const a3 = v.s3 / 3, a6 = v.s6 / 6, a12 = v.s12 / 12, aPrev = v.yPrevFull / 12;
      tM += v.mCurr; t3 += a3; t6 += a6; t12 += a12; tPrev += aPrev;
      const diff = a3 - a12;
      const pct = a12 > 1 ? fmtPct((diff / a12) * 100) : '—';
      const good = isIncomeLike ? diff >= 0 : diff <= 0;
      const dKey = H.registerDrill(`${k} (12m: ${w12.rangeLabel})`, v.ids12);

      html += `
        <tr class="clickable" data-drill="${dKey}">
          <td>${esc(v.icon)} <b>${esc(k)}</b></td>
          <td class="num">${fmtEur(v.mCurr, 0, disc)}</td>
          <td class="num"><b>${fmtEur(a3, 0, disc)}</b></td>
          <td class="num">${fmtEur(a6, 0, disc)}</td>
          <td class="num"><b>${fmtEur(a12, 0, disc)}</b></td>
          <td class="num">${fmtEur(aPrev, 0, disc)}</td>
          <td class="num ${good ? 'pos' : 'neg'}"><b>${!disc && diff > 0 ? '+' : ''}${fmtEur(diff, 0, disc)}/m</b> (${pct})</td>
        </tr>
      `;
    });

    const totDiff = t3 - t12;
    const totPct = t12 > 1 ? fmtPct((totDiff / t12) * 100) : '—';
    const totGood = isIncomeLike ? totDiff >= 0 : totDiff <= 0;

    html += `
      <tr style="font-weight:800;background:var(--surface-2);">
        <td>Total (${esc(fTipus)} en €/mes)</td>
        <td class="num">${fmtEur(tM, 0, disc)}</td>
        <td class="num">${fmtEur(t3, 0, disc)}</td>
        <td class="num">${fmtEur(t6, 0, disc)}</td>
        <td class="num">${fmtEur(t12, 0, disc)}</td>
        <td class="num">${fmtEur(tPrev, 0, disc)}</td>
        <td class="num ${totGood ? 'pos' : 'neg'}">${!disc && totDiff > 0 ? '+' : ''}${fmtEur(totDiff, 0, disc)}/m (${totPct})</td>
      </tr>
    </tbody></table>`;

    document.getElementById('comp-table-box').innerHTML = html;
  } else {
    const entries = Object.entries(agg)
      .filter(([, v]) => Math.abs(v.ytdCurr) >= 1 || Math.abs(v.yPrevFull) >= 1)
      .sort((a, b) => b[1].ytdCurr - a[1].ytdCurr);

    let tYTD = 0, tRef3 = 0, tP1 = 0, tP2 = 0;

    let html = `<table><thead><tr>
      <th>${lvlTitle}</th>
      <th class="num">YTD Gen–${MESOS[S.month - 1]} ${S.year}</th>
      <th class="num">Ref. YTD 3 anys</th>
      <th class="num">Total ${S.year - 1}</th>
      <th class="num">Total ${S.year - 2}</th>
      <th class="num">Δ YTD vs Ref. 3a</th>
    </tr></thead><tbody>`;

    entries.forEach(([k, v]) => {
      const ref3 = refYears.length
        ? refYears.reduce((s, ry) => s + (v.ytdByRef[ry] || 0), 0) / refYears.length
        : 0;
      tYTD += v.ytdCurr; tRef3 += ref3; tP1 += v.yPrevFull; tP2 += v.yPrev2Full;
      const diff = v.ytdCurr - ref3;
      const pct = ref3 > 1 ? fmtPct((diff / ref3) * 100) : '—';
      const good = isIncomeLike ? diff >= 0 : diff <= 0;
      const dKey = H.registerDrill(`${k} (Gen–${MESOS[S.month - 1]} ${S.year})`, v.idsYTD);

      html += `
        <tr class="clickable" data-drill="${dKey}">
          <td>${esc(v.icon)} <b>${esc(k)}</b></td>
          <td class="num"><b>${fmtEur(v.ytdCurr, 0, disc)}</b></td>
          <td class="num">${fmtEur(ref3, 0, disc)}</td>
          <td class="num">${fmtEur(v.yPrevFull, 0, disc)}</td>
          <td class="num">${fmtEur(v.yPrev2Full, 0, disc)}</td>
          <td class="num ${good ? 'pos' : 'neg'}"><b>${!disc && diff > 0 ? '+' : ''}${fmtEur(diff, 0, disc)}</b> (${pct})</td>
        </tr>
      `;
    });

    const totDiff = tYTD - tRef3;
    const totPct = tRef3 > 1 ? fmtPct((totDiff / tRef3) * 100) : '—';
    const totGood = isIncomeLike ? totDiff >= 0 : totDiff <= 0;

    html += `
      <tr style="font-weight:800;background:var(--surface-2);">
        <td>Total (${esc(fTipus)})</td>
        <td class="num">${fmtEur(tYTD, 0, disc)}</td>
        <td class="num">${fmtEur(tRef3, 0, disc)}</td>
        <td class="num">${fmtEur(tP1, 0, disc)}</td>
        <td class="num">${fmtEur(tP2, 0, disc)}</td>
        <td class="num ${totGood ? 'pos' : 'neg'}">${!disc && totDiff > 0 ? '+' : ''}${fmtEur(totDiff, 0, disc)} (${totPct})</td>
      </tr>
    </tbody></table>`;

    document.getElementById('comp-table-box').innerHTML = html;
  }
}

/* ======================== 4. SÈRIES DE PROJECTES I MATRIU FIXA 12M ======================== */

function renderProjectSeriesChart() {
  const curS = document.getElementById('comp-serie').value;
  const eds = (S.model.projectes || [])
    .filter(p => p.serie && p.serie === curS)
    .sort((a, b) => (a.any || 0) - (b.any || 0));

  if (!eds.length) {
    H.drawChart('chart-serie', { type: 'bar', data: { labels: [], datasets: [] }, options: { responsive: true, maintainAspectRatio: false } });
    return;
  }

  const catsInS = new Set();
  const byEdCat = {};
  const baseMovs = movsByProc(S.model, S.proc);

  eds.forEach(ed => {
    byEdCat[ed.projecte] = {};
    baseMovs.filter(m => m.proj === ed.projecte && normKey(m.tipus) === 'despesa').forEach(m => {
      catsInS.add(m.cat);
      byEdCat[ed.projecte][m.cat] = (byEdCat[ed.projecte][m.cat] || 0) + (-m.imp);
    });
  });

  const dsS = Array.from(catsInS).map((cat, idx) => ({
    label: cat,
    data: eds.map(ed => Math.max(0, Math.round(byEdCat[ed.projecte][cat] || 0))),
    backgroundColor: PALETTE[idx % PALETTE.length],
    borderRadius: 4
  }));

  H.drawChart('chart-serie', {
    type: 'bar',
    data: { labels: eds.map(e => e.projecte), datasets: dsS },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true } }
    }
  });
}

function renderFixed12Matrix(disc) {
  const yms12 = [];
  let cy = S.year, cm = S.month;
  for (let i = 0; i < 12; i++) {
    yms12.unshift(`${cy}-${String(cm).padStart(2, '0')}`);
    cm--;
    if (cm === 0) { cm = 12; cy--; }
  }
  const ymSet = new Set(yms12);

  const fixMat = {};
  movsByProc(S.model, S.proc).forEach(m => {
    if (normKey(m.tipus) !== 'despesa' || m.estr !== 'Fix' || !ymSet.has(m.ym)) return;
    if (!fixMat[m.cat]) fixMat[m.cat] = { icona: m.icona, byYM: {}, ids: [] };
    fixMat[m.cat].byYM[m.ym] = (fixMat[m.cat].byYM[m.ym] || 0) + (-m.imp);
    fixMat[m.cat].ids.push(m.id);
  });

  let html = `<table><thead><tr>
    <th>Categoria Fixa</th>
    ${yms12.map(ym => `<th class="num">${ym.slice(5)}/${ym.slice(2, 4)}</th>`).join('')}
    <th class="num">Mitjana</th>
  </tr></thead><tbody>`;

  Object.keys(fixMat).sort((a, b) => a.localeCompare(b, 'ca')).forEach(cat => {
    const entry = fixMat[cat];
    const vals = yms12.map(ym => entry.byYM[ym] || 0);
    const avg = vals.reduce((a, b) => a + b, 0) / 12;
    const dKey = H.registerDrill(`Fix 12m: ${cat}`, entry.ids);

    html += `<tr class="clickable" data-drill="${dKey}"><td>${esc(entry.icona)} <b>${esc(cat)}</b></td>` +
      vals.map(v => {
        const spike = v > avg * 1.2 && avg > 15;
        return `<td class="num ${spike ? 'neg' : ''}" style="${spike ? 'font-weight:800;' : ''}">${Math.abs(v) >= 0.5 ? fmtEur(v, 0, disc) : '—'}</td>`;
      }).join('') +
      `<td class="num" style="background:var(--surface-2);"><b>${fmtEur(avg, 0, disc)}</b></td></tr>`;
  });

  html += `</tbody></table>`;
  document.getElementById('fix12-box').innerHTML = html;
}
