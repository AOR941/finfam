/**
 * FINANCES FAMILIARS v0.2 — js/tab-pressupost.js
 * Pestanya 2 (Pressupost): Sempre a escala global familiar ('Tots').
 * Corbes de despesa en pendent negatiu (0 € -> -€), taules mensuals/bosses i lupa transversal de Projectes.
 */

import {
  MESOS, esc, fmtEur, normKey,
  getBudgetForYear, isAnnualBag, isImprevistBag
} from './engine.js';

let S = null;
let H = null;

export function initTabPressupost(state, helpers) {
  S = state;
  H = helpers;

  document.getElementById('pace-inc-fix').addEventListener('change', (e) => {
    S.budPaceIncludeFix = e.target.checked;
    renderPressupost();
  });
}

export function renderPressupost() {
  if (!S?.model) return;
  const disc = S.discreet;
  const bud = getBudgetForYear(S.model, S.year);
  const mIdx = S.month - 1;
  // Sempre moviments familiars ('Tots') segons Punt 3A
  const msYear = S.model.movs.filter(m => m.any === S.year);

  // Avisos contextuals
  const banners = [];
  if (S.proc !== 'Tots') {
    banners.push(`<div class="banner-info banner-teal">
      👨‍👩‍👧‍👧 El pressupost és únic per a tota la família: aquesta pestanya mostra sempre l'execució global familiar (independentment del filtre «${esc(S.proc)}»).
    </div>`);
  }
  if (bud.isFallback && bud.rows.length) {
    banners.push(`<div class="banner-info banner-amber">
      ℹ️ Sense pressupost específic per a <b>${S.year}</b>; comparant contra la plantilla de <b>${bud.refYear}</b>.
    </div>`);
  }
  document.getElementById('pressupost-banners').innerHTML = banners.join('');

  renderBudgetTables(bud.rows, msYear, mIdx, disc);
  renderProjectsLupa(disc);
  renderMonthlyNegativePace(bud.rows, msYear, mIdx, disc);
  renderAnnualNegativePace(bud.rows, msYear, mIdx, disc);
}

function renderBudgetTables(budRows, msYear, mIdx, disc) {
  const renderBlock = (filterFn, targetId, isAnnual) => {
    const rows = budRows.filter(filterFn);
    let totP = 0, totR = 0;

    let html = `<table><thead><tr>
      <th>Grup</th><th>Estructura</th><th class="num">Previst</th>
      <th class="num">Executat</th><th class="num">Marge</th><th style="width:140px;">Consum</th>
    </tr></thead><tbody>`;

    rows.forEach(r => {
      const prev = isAnnual ? r.total : (r.mesos[mIdx] || 0);
      const isImp = isImprevistBag(r, S.model);
      const movs = msYear.filter(m =>
        normKey(m.tipus) === 'despesa' &&
        (isAnnual ? true : m.mes === S.month) &&
        (isImp ? m.exc === 'Imprevist' : (m.exc === '' && m.grup === r.grup && m.estr === r.estructura))
      );
      const exec = movs.reduce((s, m) => s - m.imp, 0);
      const diff = prev - exec;
      totP += prev;
      totR += exec;
      const pct = prev > 0 ? Math.min(100, Math.max(0, Math.round((exec / prev) * 100))) : (exec > 0 ? 100 : 0);
      const dKey = H.registerDrill(`${r.grup} (${isAnnual ? S.year : MESOS[mIdx] + ' ' + S.year})`, movs.map(x => x.id));

      html += `
        <tr class="clickable" data-drill="${dKey}">
          <td><b>${isImp ? '🛟 ' : ''}${esc(r.grup)}</b></td>
          <td><span class="badge">${esc(isImp ? 'Imprevist' : r.estructura)}</span></td>
          <td class="num">${fmtEur(prev, 0, disc)}</td>
          <td class="num"><b>${fmtEur(exec, 0, disc)}</b></td>
          <td class="num ${diff >= 0 ? 'pos' : 'neg'}"><b>${fmtEur(diff, 0, disc)}</b></td>
          <td>
            <div class="prog-wrap" style="margin-top:0;">
              <div class="prog-bar" style="width:${pct}%;background:${diff >= 0 ? 'var(--accent)' : 'var(--red)'}"></div>
            </div>
          </td>
        </tr>
      `;
    });

    const totDiff = totP - totR;
    html += `
      <tr style="font-weight:800;background:var(--surface-2);">
        <td colspan="2">Total bloc</td>
        <td class="num">${fmtEur(totP, 0, disc)}</td>
        <td class="num">${fmtEur(totR, 0, disc)}</td>
        <td class="num ${totDiff >= 0 ? 'pos' : 'neg'}">${fmtEur(totDiff, 0, disc)}</td>
        <td></td>
      </tr>
    </tbody></table>`;

    document.getElementById(targetId).innerHTML = html;
  };

  renderBlock(r => r.modNorm === 'variable mensual', 'bud-var-box', false);
  renderBlock(r => r.modNorm === 'fix mensual', 'bud-fix-box', false);
  renderBlock(isAnnualBag, 'bud-bossa-box', true);
}

function renderProjectsLupa(disc) {
  const projs = (S.model.projectes || []).filter(p => p.actiu || p.any === S.year || p.any === S.year - 1);
  let html = `<table><thead><tr>
    <th>Projecte</th><th>Sèrie</th><th>Estat</th>
    <th class="num">Gastat acumulat</th><th class="num">Pressupost lupa</th><th class="num">Marge</th>
  </tr></thead><tbody>`;

  projs.forEach(p => {
    const movs = S.model.movs.filter(m => m.proj === p.projecte && normKey(m.tipus) === 'despesa');
    const spent = movs.reduce((s, m) => s - m.imp, 0);
    const hasB = p.pressupost !== null && p.pressupost > 0;
    const diff = hasB ? (p.pressupost - spent) : 0;
    const dKey = H.registerDrill(`Projecte: ${p.projecte}`, movs.map(x => x.id));

    html += `
      <tr class="clickable" data-drill="${dKey}">
        <td>${esc(p.icona || '🏷️')} <b>${esc(p.projecte)}</b></td>
        <td>${esc(p.serie || '—')}</td>
        <td><span class="badge">${p.actiu ? 'Actiu' : 'Històric'}</span></td>
        <td class="num"><b>${fmtEur(spent, 0, disc)}</b></td>
        <td class="num">${hasB ? fmtEur(p.pressupost, 0, disc) : '—'}</td>
        <td class="num ${!hasB ? '' : (diff >= 0 ? 'pos' : 'neg')}"><b>${hasB ? fmtEur(diff, 0, disc) : '—'}</b></td>
      </tr>
    `;
  });

  html += `</tbody></table>`;
  document.getElementById('bud-proj-box').innerHTML = html;
}

function renderMonthlyNegativePace(budRows, msYear, mIdx, disc) {
  const incFix = Boolean(S.budPaceIncludeFix);
  document.getElementById('pace-inc-fix').checked = incFix;

  const targetRows = budRows.filter(r =>
    r.modNorm === 'variable mensual' || (incFix && r.modNorm === 'fix mensual')
  );
  const allowedKeys = new Set(targetRows.map(r => `${r.grup}||${r.estructura}`));
  const budMonthTot = targetRows.reduce((s, r) => s + (r.mesos[mIdx] || 0), 0);

  const days = new Date(S.year, S.month, 0).getDate();
  const dailyOut = Array(days).fill(0);

  msYear.forEach(m => {
    if (m.mes !== S.month || normKey(m.tipus) !== 'despesa' || m.exc !== '') return;
    if (!allowedKeys.has(`${m.grup}||${m.estr}`)) return;
    const d = Math.min(days, Math.max(1, parseInt(m.dVal.slice(8, 10), 10) || 1));
    dailyOut[d - 1] += -m.imp; // magnitud positiva gastada aquell dia
  });

  const today = S.model.today;
  const tYr = parseInt(today.slice(0, 4), 10);
  const tMo = parseInt(today.slice(5, 7), 10);
  const tDay = parseInt(today.slice(8, 10), 10);
  const isCurrMonth = (S.year === tYr && S.month === tMo);
  const isFutureMonth = (S.year > tYr) || (S.year === tYr && S.month > tMo);

  let run = 0;
  const negActual = dailyOut.map((v, idx) => {
    if (isFutureMonth) return null;
    if (isCurrMonth && idx + 1 > tDay) return null;
    run += v;
    return -Math.round(run); // Pendent negatiu: 0 € -> -€
  });

  const negIdeal = Array.from({ length: days }, (_, idx) =>
    -Math.round((budMonthTot * (idx + 1)) / days)
  );
  const negFloor = Array(days).fill(-Math.round(budMonthTot));

  document.getElementById('pace-m-lbl').textContent =
    `Sostre (${incFix ? 'Fix+Var' : 'Variable'}): ${fmtEur(-budMonthTot, 0, disc)}`;

  const overBudget = run > budMonthTot && budMonthTot > 0;

  H.drawChart('chart-pace-m', {
    type: 'line',
    data: {
      labels: Array.from({ length: days }, (_, i) => i + 1),
      datasets: [
        {
          label: incFix ? 'Despesa acumulada (Fix+Var)' : 'Despesa variable acumulada',
          data: negActual,
          borderColor: overBudget ? '#dc2626' : '#0f766e',
          backgroundColor: overBudget ? 'rgba(220, 38, 38, 0.12)' : 'rgba(15, 118, 110, 0.12)',
          fill: 'origin',
          borderWidth: 2.5,
          pointRadius: 0,
          pointHitRadius: 8,
          tension: 0.15
        },
        {
          label: 'Ritme lineal previst',
          data: negIdeal,
          borderColor: '#64748b',
          borderDash: [4, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false
        },
        {
          label: 'Límit mensual',
          data: negFloor,
          borderColor: '#dc2626',
          borderDash: [6, 4],
          borderWidth: 1.6,
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { max: 0 } }
    }
  });
}

function renderAnnualNegativePace(budRows, msYear, mIdx, disc) {
  const incRow = budRows.find(r => r.modNorm === 'ingres mensual');
  const incMonths = incRow ? incRow.mesos : Array(12).fill(0);

  const monthlyExp = Array(12).fill(0);
  msYear.forEach(m => {
    if (normKey(m.tipus) === 'despesa' && m.exc !== 'Extraordinari') {
      monthlyExp[m.mes - 1] += -m.imp;
    }
  });

  let rExp = 0, rInc = 0;
  const negCumExp = [];
  const cumInc = [];
  for (let i = 0; i < 12; i++) {
    rExp += monthlyExp[i];
    rInc += incMonths[i] || 0;
    negCumExp.push(i <= mIdx ? -Math.round(rExp) : null);
    cumInc.push(rInc);
  }

  const llindars = String(S.model.config.LLINDARS_ESTALVI || '0,10,20')
    .split(',')
    .map(x => parseFloat(x.trim()))
    .filter(x => Number.isFinite(x))
    .sort((a, b) => a - b);

  const thColors = ['#dc2626', '#d97706', '#16a34a', '#2563eb'];
  const datasets = [
    {
      label: 'Despesa anual acumulada',
      data: negCumExp,
      borderColor: '#0f766e',
      backgroundColor: 'rgba(15, 118, 110, 0.11)',
      fill: 'origin',
      borderWidth: 2.6,
      tension: 0.15
    }
  ];

  llindars.forEach((pct, idx) => {
    datasets.push({
      label: `Llindar Estalvi ${pct}%`,
      data: cumInc.map(v => -Math.round(v * (1 - pct / 100))),
      borderColor: thColors[idx % thColors.length],
      borderDash: [5, 4],
      pointRadius: 0,
      borderWidth: 1.6,
      fill: false
    });
  });

  document.getElementById('pace-y-lbl').textContent = `Ingrés anual previst: ${fmtEur(rInc, 0, disc)}`;

  H.drawChart('chart-pace-y', {
    type: 'line',
    data: { labels: MESOS, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { max: 0 } }
    }
  });
}
