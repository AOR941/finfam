/**
 * FINANCES FAMILIARS v0.2 — js/tab-comparatives.js
 * Pestanya 3 (Comparatives): Selector dinàmic de Tipus, comparativa interanual/intermensual,
 * distribució anual en barres positives, comparador de sèries de projectes i matriu 12m de Despesa Fixa.
 */

import { MESOS, PALETTE, esc, fmtEur, fmtPct, normKey, movsByProc } from './engine.js';

let S = null;
let H = null;

export function initTabComparatives(state, helpers) {
  S = state;
  H = helpers;

  ['comp-tipus', 'comp-level', 'comp-ext', 'comp-serie'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => renderComparatives());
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

  // Sèries de projectes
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

export function renderComparatives() {
  if (!S?.model) return;
  const disc = S.discreet;
  const selTipus = document.getElementById('comp-tipus');
  if (!selTipus.options.length) setupComparativesControls();

  const fTipus = selTipus.value || 'Despesa';
  const isIncomeLike = normKey(fTipus) === 'ingres';
  const lvl = document.getElementById('comp-level').value;
  const incExt = document.getElementById('comp-ext').checked;

  const ms = movsByProc(S.model, S.proc).filter(m =>
    m.tipus === fTipus && (incExt || m.exc !== 'Extraordinari')
  );

  const prevMo = S.month === 1 ? 12 : S.month - 1;
  const prevMoYr = S.month === 1 ? S.year - 1 : S.year;

  const agg = {};
  ms.forEach(m => {
    const k = lvl === 'area' ? m.area : (lvl === 'grup' ? m.grup : m.cat);
    if (!agg[k]) agg[k] = { mCurr: 0, mPrev: 0, mYoY: 0, yCurr: 0, yPrev: 0, idsY: [] };
    // Magnitud positiva per comparar volums amb naturalitat
    const v = isIncomeLike ? m.imp : -m.imp;
    if (m.any === S.year && m.mes === S.month) agg[k].mCurr += v;
    if (m.any === prevMoYr && m.mes === prevMo) agg[k].mPrev += v;
    if (m.any === S.year - 1 && m.mes === S.month) agg[k].mYoY += v;
    if (m.any === S.year) { agg[k].yCurr += v; agg[k].idsY.push(m.id); }
    if (m.any === S.year - 1) agg[k].yPrev += v;
  });

  const entries = Object.entries(agg)
    .filter(([, v]) => Math.abs(v.yCurr) >= 0.5 || Math.abs(v.yPrev) >= 0.5)
    .sort((a, b) => b[1].yCurr - a[1].yCurr);

  let totMCurr = 0, totMPrev = 0, totMYoY = 0, totYCurr = 0, totYPrev = 0;

  let html = `<table><thead><tr>
    <th>${lvl === 'area' ? 'Àrea' : (lvl === 'grup' ? 'Grup' : 'Categoria')}</th>
    <th class="num">${MESOS[S.month - 1]} ${S.year}</th>
    <th class="num">${MESOS[prevMo - 1]} ${prevMoYr}</th>
    <th class="num">${MESOS[S.month - 1]} ${S.year - 1}</th>
    <th class="num">Total ${S.year}</th>
    <th class="num">Total ${S.year - 1}</th>
    <th class="num">Δ Anual</th>
  </tr></thead><tbody>`;

  entries.forEach(([k, v]) => {
    totMCurr += v.mCurr; totMPrev += v.mPrev; totMYoY += v.mYoY;
    totYCurr += v.yCurr; totYPrev += v.yPrev;
    const diffY = v.yCurr - v.yPrev;
    const pctY = v.yPrev > 0 ? fmtPct((diffY / v.yPrev) * 100) : '—';
    const good = isIncomeLike ? diffY >= 0 : diffY <= 0;
    const dKey = H.registerDrill(`${k} (${S.year})`, v.idsY);

    html += `
      <tr class="clickable" data-drill="${dKey}">
        <td><b>${esc(k)}</b></td>
        <td class="num"><b>${fmtEur(v.mCurr, 0, disc)}</b></td>
        <td class="num">${fmtEur(v.mPrev, 0, disc)}</td>
        <td class="num">${fmtEur(v.mYoY, 0, disc)}</td>
        <td class="num"><b>${fmtEur(v.yCurr, 0, disc)}</b></td>
        <td class="num">${fmtEur(v.yPrev, 0, disc)}</td>
        <td class="num ${good ? 'pos' : 'neg'}"><b>${!disc && diffY > 0 ? '+' : ''}${fmtEur(diffY, 0, disc)}</b> (${pctY})</td>
      </tr>
    `;
  });

  const totDiffY = totYCurr - totYPrev;
  const totPctY = totYPrev > 0 ? fmtPct((totDiffY / totYPrev) * 100) : '—';
  const totGood = isIncomeLike ? totDiffY >= 0 : totDiffY <= 0;

  html += `
    <tr style="font-weight:800;background:var(--surface-2);">
      <td>Total (${esc(fTipus)})</td>
      <td class="num">${fmtEur(totMCurr, 0, disc)}</td>
      <td class="num">${fmtEur(totMPrev, 0, disc)}</td>
      <td class="num">${fmtEur(totMYoY, 0, disc)}</td>
      <td class="num">${fmtEur(totYCurr, 0, disc)}</td>
      <td class="num">${fmtEur(totYPrev, 0, disc)}</td>
      <td class="num ${totGood ? 'pos' : 'neg'}">${!disc && totDiffY > 0 ? '+' : ''}${fmtEur(totDiffY, 0, disc)} (${totPctY})</td>
    </tr>
  </tbody></table>`;

  document.getElementById('comp-table-box').innerHTML = html;

  // Gràfic de barres en positiu: Distribució Top 12
  const top = entries.slice(0, 12);
  H.drawChart('chart-dist', {
    type: 'bar',
    data: {
      labels: top.map(x => x[0]),
      datasets: [
        {
          label: `${fTipus} ${S.year}`,
          data: top.map(x => Math.max(0, Math.round(x[1].yCurr))),
          backgroundColor: '#0f766e',
          borderRadius: 5
        },
        {
          label: `${fTipus} ${S.year - 1}`,
          data: top.map(x => Math.max(0, Math.round(x[1].yPrev))),
          backgroundColor: 'rgba(100, 116, 139, 0.35)',
          borderRadius: 5
        }
      ]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false
    }
  });

  renderProjectSeriesChart();
  renderFixed12Matrix(disc);
}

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
    if (!fixMat[m.cat]) fixMat[m.cat] = { byYM: {}, ids: [] };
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

    html += `<tr class="clickable" data-drill="${dKey}"><td><b>${esc(cat)}</b></td>` +
      vals.map(v => {
        const spike = v > avg * 1.2 && avg > 15;
        return `<td class="num ${spike ? 'neg' : ''}" style="${spike ? 'font-weight:800;' : ''}">${Math.abs(v) >= 0.5 ? fmtEur(v, 0, disc) : '—'}</td>`;
      }).join('') +
      `<td class="num" style="background:var(--surface-2);"><b>${fmtEur(avg, 0, disc)}</b></td></tr>`;
  });

  html += `</tbody></table>`;
  document.getElementById('fix12-box').innerHTML = html;
}
