/**
 * FINANCES FAMILIARS v0.4 — js/tab-inici.js
 * Pestanya 1 (Inici): KPIs amb % real (>100%), Mapa de calor a amplada completa,
 * Bosses anuals amb icones i balanç net, Tresoreria amb comptes a 0,00 € plegables i zoom de Liquiditat.
 */

import {
  MESOS, esc, fmtEur, infoTip, normKey, entKey,
  movsByProc, getBudgetForYear, isAnnualBag, isImprevistBag, getLevelIcon
} from './engine.js';

let S = null;
let H = null;

export function initTabInici(state, helpers) {
  S = state;
  H = helpers;

  ['hm-inv', 'hm-ext', 'hm-all'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => renderHeatmap());
  });
  document.getElementById('tres-sort').addEventListener('change', (e) => {
    S.tresSort = e.target.value;
    renderTresoreria();
  });
  document.getElementById('chk-inactive-acc').addEventListener('change', (e) => {
    S.showInactiveAcc = e.target.checked;
    renderTresoreria();
  });
  document.querySelectorAll('[data-liq-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      S.liqScope = btn.dataset.liqScope;
      document.querySelectorAll('[data-liq-scope]').forEach(b => {
        b.classList.toggle('active', b.dataset.liqScope === S.liqScope);
      });
      renderLiqChart();
    });
  });
}

export function renderInici() {
  if (!S?.model) return;
  const bud = getBudgetForYear(S.model, S.year);
  renderBanners(bud);
  renderKPIs(bud);
  renderBossesInici(bud.rows);
  renderHeatmap();
  renderTresoreria();
  renderLiqChart();
}

function renderBanners(bud) {
  const banners = [];
  if (bud.isFallback && bud.rows.length) {
    banners.push(`<div class="banner-info banner-amber">ℹ️ La pestanya Pressupost no té files pròpies per a <b>${S.year}</b>; s'aplica com a referència la plantilla de <b>${bud.refYear}</b>.</div>`);
  }
  if (S.proc !== 'Tots') {
    banners.push(`<div class="banner-info banner-teal">👤 Diari seleccionat: <b>${esc(S.proc)}</b>. Les targetes superiors, el mapa de calor i la tresoreria mostren aquest Diari; les Bosses anuals es mantenen a escala familiar.</div>`);
  }
  document.getElementById('inici-banners').innerHTML = banners.join('');
}

function renderKPIs(bud) {
  const disc = S.discreet;
  const mIdx = S.month - 1;
  const box = document.getElementById('inici-kpis');

  if (S.proc !== 'Tots') {
    const ms = movsByProc(S.model, S.proc).filter(m => m.any === S.year);
    let incM = 0, incY = 0, expM = 0, expY = 0, trM = 0, trY = 0;
    const idsIncM = [], idsExpM = [], idsTrM = [], idsNetM = [];

    ms.forEach(m => {
      if (m.exc === 'Extraordinari') return;
      const tNorm = normKey(m.tipus);
      if (tNorm === 'ingres') {
        if (m.mes === S.month) { incM += m.imp; idsIncM.push(m.id); idsNetM.push(m.id); }
        if (m.mes <= S.month) incY += m.imp;
      } else if (tNorm === 'despesa') {
        if (m.mes === S.month) { expM += m.imp; idsExpM.push(m.id); idsNetM.push(m.id); }
        if (m.mes <= S.month) expY += m.imp;
      } else if (tNorm === 'traspas comu') {
        if (m.mes === S.month) { trM += m.imp; idsTrM.push(m.id); idsNetM.push(m.id); }
        if (m.mes <= S.month) trY += m.imp;
      }
    });

    const netM = incM + expM + trM;
    const netY = incY + expY + trY;

    const dInc = H.registerDrill(`Ingressos ${S.proc} (${MESOS[mIdx]} ${S.year})`, idsIncM);
    const dExp = H.registerDrill(`Despesa directa ${S.proc} (${MESOS[mIdx]} ${S.year})`, idsExpM);
    const dTr  = H.registerDrill(`Traspàs Comú ${S.proc} (${MESOS[mIdx]} ${S.year})`, idsTrM);
    const dNet = H.registerDrill(`Flux operatiu ${S.proc} (${MESOS[mIdx]} ${S.year})`, idsNetM);

    box.innerHTML = `
      <div class="card kpi-card kpi-pos" data-drill="${dInc}">
        <div class="kpi-lbl"><span>Ingressos propis (${MESOS[mIdx]})</span>${infoTip('Ingressos no extraordinaris registrats en aquest Diari durant el mes seleccionat.')}</div>
        <div class="kpi-val pos">${fmtEur(incM, 0, disc)}</div>
        <div class="kpi-sub"><span>Acumulat YTD:</span><b>${fmtEur(incY, 0, disc)}</b></div>
      </div>
      <div class="card kpi-card kpi-neg" data-drill="${dExp}">
        <div class="kpi-lbl"><span>Despesa directa (${MESOS[mIdx]})</span>${infoTip('Despeses operatives i imprevistes pagades directament des d\'aquest Diari.')}</div>
        <div class="kpi-val neg">${fmtEur(expM, 0, disc)}</div>
        <div class="kpi-sub"><span>Acumulat YTD:</span><b>${fmtEur(expY, 0, disc)}</b></div>
      </div>
      <div class="card kpi-card kpi-neutral" data-drill="${dTr}">
        <div class="kpi-lbl"><span>Traspàs Comú (${MESOS[mIdx]})</span>${infoTip('Aportacions sortints (-) cap al Comú o entrades (+) rebudes al Comú durant el mes.')}</div>
        <div class="kpi-val ${trM >= 0 ? 'pos' : ''}">${fmtEur(trM, 0, disc)}</div>
        <div class="kpi-sub"><span>Acumulat YTD:</span><b>${fmtEur(trY, 0, disc)}</b></div>
      </div>
      <div class="card kpi-card ${netM >= 0 ? 'kpi-pos' : 'kpi-neg'}" data-drill="${dNet}">
        <div class="kpi-lbl"><span>Flux net Diari (${MESOS[mIdx]})</span>${infoTip('Balanç operatiu del Diari al mes: Ingressos + Despesa directa + Traspàs Comú.')}</div>
        <div class="kpi-val ${netM >= 0 ? 'pos' : 'neg'}">${fmtEur(netM, 0, disc)}</div>
        <div class="kpi-sub"><span>Flux net YTD:</span><b>${fmtEur(netY, 0, disc)}</b></div>
      </div>
    `;
    return;
  }

  const varRows = bud.rows.filter(r => r.modNorm === 'variable mensual');
  const varKeys = new Set(varRows.map(r => `${r.grup}||${r.estructura}`));

  const budVarMonth = varRows.reduce((s, r) => s + (r.mesos[mIdx] || 0), 0);
  let budVarYTD = 0;
  for (let m = 0; m <= mIdx; m++) {
    budVarYTD += varRows.reduce((s, r) => s + (r.mesos[m] || 0), 0);
  }

  let spentVarMonth = 0, spentVarYTD = 0, incOpYTD = 0, expOpYTD = 0;
  const idsVarM = [], idsVarYTD = [], idsEstYTD = [];

  S.model.movs.forEach(m => {
    if (m.any !== S.year || m.exc === 'Extraordinari') return;
    const tNorm = normKey(m.tipus);
    if (tNorm === 'ingres' && m.mes <= S.month) {
      incOpYTD += m.imp;
      idsEstYTD.push(m.id);
    } else if (tNorm === 'despesa') {
      if (m.mes <= S.month) {
        expOpYTD += -m.imp;
        idsEstYTD.push(m.id);
      }
      if (m.exc === '' && varKeys.has(`${m.grup}||${m.estr}`)) {
        if (m.mes === S.month) {
          spentVarMonth += -m.imp;
          idsVarM.push(m.id);
        }
        if (m.mes <= S.month) {
          spentVarYTD += -m.imp;
          idsVarYTD.push(m.id);
        }
      }
    }
  });

  const dispMonth = budVarMonth - spentVarMonth;
  const ytdRollover = budVarYTD - spentVarYTD;
  const estalviYTD = incOpYTD - expOpYTD;

  const today = S.model.today;
  const tYr = parseInt(today.slice(0, 4), 10);
  const tMo = parseInt(today.slice(5, 7), 10);
  const tDay = parseInt(today.slice(8, 10), 10);
  const daysInMonth = new Date(S.year, S.month, 0).getDate();
  const isCurrMonth = (S.year === tYr && S.month === tMo);
  const daysLeft = isCurrMonth ? Math.max(1, daysInMonth - tDay + 1) : daysInMonth;
  const eurPerDay = isCurrMonth ? (dispMonth / daysLeft) : (dispMonth / daysInMonth);
  const pacePct = isCurrMonth ? Math.round((tDay / daysInMonth) * 100) : 100;
  const rawUsedPct = budVarMonth > 0 ? Math.max(0, Math.round((spentVarMonth / budVarMonth) * 100)) : 0;
  const barUsedPct = Math.min(100, rawUsedPct);
  const saveRate = incOpYTD > 0 ? Math.round((estalviYTD / incOpYTD) * 100) : 0;

  const dVarM = H.registerDrill(`Despesa Variable Mensual (${MESOS[mIdx]} ${S.year})`, idsVarM);
  const dVarY = H.registerDrill(`Despesa Variable YTD (Gen–${MESOS[mIdx]} ${S.year})`, idsVarYTD);
  const dEstY = H.registerDrill(`Balanç Operatiu YTD (Gen–${MESOS[mIdx]} ${S.year})`, idsEstYTD);

  box.innerHTML = `
    <div class="card kpi-card ${dispMonth >= 0 ? 'kpi-pos' : 'kpi-neg'}" data-drill="${dVarM}">
      <div class="kpi-lbl">
        <span>Disponible variable (${MESOS[mIdx]})</span>
        ${infoTip('Pressupost Variable mensual menys despesa operativa variable del mes (sense Bosses anuals ni Imprevistos). La ratlla vertical indica el dia actual del mes.')}
      </div>
      <div class="kpi-val ${dispMonth >= 0 ? 'pos' : 'neg'}">${fmtEur(dispMonth, 0, disc)}</div>
      <div class="kpi-sub">
        <span>${fmtEur(spentVarMonth, 0, disc)} / ${fmtEur(budVarMonth, 0, disc)}</span>
        <span>Mes: ${pacePct}%</span>
      </div>
      <div class="prog-wrap">
        <div class="pace-mark" style="left:${pacePct}%"></div>
        <div class="prog-bar" style="width:${barUsedPct}%;background:${dispMonth >= 0 ? 'var(--accent)' : 'var(--red)'}"></div>
      </div>
    </div>

    <div class="card kpi-card ${eurPerDay >= 0 ? '' : 'kpi-neg'}" data-drill="${dVarM}">
      <div class="kpi-lbl">
        <span>${isCurrMonth ? `Marge diari (${daysLeft}d)` : 'Mitjana diària'}</span>
        ${infoTip('Disponible variable dividit pels dies que queden de mes (inclòs avui). Es reinicia a zero cada dia 1 de mes.')}
      </div>
      <div class="kpi-val ${eurPerDay >= 0 ? '' : 'neg'}">${disc ? '•••• €/d' : `${fmtEur(eurPerDay, 0, false)}/d`}</div>
      <div class="kpi-sub">
        <span>Reinici dia 1</span>
        <span class="${rawUsedPct > 100 ? 'neg' : ''}" style="${rawUsedPct > 100 ? 'font-weight:700;' : ''}">${rawUsedPct}% consumit</span>
      </div>
    </div>

    <div class="card kpi-card ${ytdRollover >= 0 ? 'kpi-pos' : 'kpi-neg'}" data-drill="${dVarY}">
      <div class="kpi-lbl">
        <span>Arrossegament YTD (Gen–${MESOS[mIdx]})</span>
        ${infoTip('Coixí o dèficit acumulat de les partides de Variable mensual des de l\'1 de gener fins al final del mes seleccionat.')}
      </div>
      <div class="kpi-val ${ytdRollover >= 0 ? 'pos' : 'neg'}">${!disc && ytdRollover > 0 ? '+' : ''}${fmtEur(ytdRollover, 0, disc)}</div>
      <div class="kpi-sub">
        <span>Real: ${fmtEur(spentVarYTD, 0, disc)}</span>
        <span>Prev: ${fmtEur(budVarYTD, 0, disc)}</span>
      </div>
    </div>

    <div class="card kpi-card ${estalviYTD >= 0 ? 'kpi-pos' : 'kpi-neg'}" data-drill="${dEstY}">
      <div class="kpi-lbl">
        <span>Estalvi operatiu YTD (${MESOS[mIdx]})</span>
        ${infoTip('Ingressos menys tota la Despesa (Fix + Variable + Bosses + Imprevistos) acumulada de gener fins al mes seleccionat, excloent Extraordinaris.')}
      </div>
      <div class="kpi-val ${estalviYTD >= 0 ? 'pos' : 'neg'}">${fmtEur(estalviYTD, 0, disc)}</div>
      <div class="kpi-sub">
        <span>Taxa estalvi: <b>${saveRate}%</b></span>
        <span>Ing: ${fmtEur(incOpYTD, 0, disc)}</span>
      </div>
    </div>
  `;
}

function renderBossesInici(budRows) {
  const disc = S.discreet;
  const bosses = budRows.filter(isAnnualBag);
  let totB = 0, totS = 0;

  const html = bosses.map(b => {
    const isImp = isImprevistBag(b, S.model);
    const bagIcon = isImp
      ? (S.model.grupIconMap?.[b.grup] || '🛟')
      : getLevelIcon(S.model, 'grup', b.grup);
    const movs = S.model.movs.filter(m =>
      m.any === S.year && normKey(m.tipus) === 'despesa' &&
      (isImp ? m.exc === 'Imprevist' : (m.exc === '' && m.grup === b.grup && m.estr === b.estructura))
    );
    const spent = movs.reduce((s, m) => s - m.imp, 0);
    const rem = b.total - spent;
    totB += b.total;
    totS += spent;
    const pct = b.total > 0 ? Math.min(100, Math.max(0, Math.round((spent / b.total) * 100))) : (spent > 0 ? 100 : 0);
    const over = spent > b.total;
    const dKey = H.registerDrill(`Bossa: ${b.grup} (${S.year})`, movs.map(x => x.id));

    return `
      <div class="bossa-item" data-drill="${dKey}">
        <div class="bossa-top">
          <span class="bossa-name">${esc(bagIcon)} ${esc(b.grup)}</span>
          <span class="bossa-nums">
            <b>${fmtEur(spent, 0, disc)}</b> / ${fmtEur(b.total, 0, disc)}
            <span class="${over ? 'neg' : 'pos'}">(${!disc && rem > 0 ? '+' : ''}${fmtEur(rem, 0, disc)})</span>
          </span>
        </div>
        <div class="prog-wrap" style="height:6px;margin-top:5px;">
          <div class="prog-bar" style="width:${pct}%;background:${over ? 'var(--red)' : 'var(--accent)'}"></div>
        </div>
      </div>
    `;
  }).join('');

  const totRem = totB - totS;
  const totOver = totRem < -0.5;
  document.getElementById('bosses-tot-lbl').innerHTML = bosses.length
    ? `<span><b>${fmtEur(totS, 0, disc)}</b> / ${fmtEur(totB, 0, disc)} <b class="${totOver ? 'neg' : 'pos'}">(${!disc && totRem > 0 ? '+' : ''}${fmtEur(totRem, 0, disc)})</b></span>`
    : '';
  document.getElementById('bosses-inici-box').innerHTML = html || `<div class="kpi-lbl">Cap bossa configurada a Pressupost.</div>`;
}

function renderHeatmap() {
  if (!S?.model) return;
  const disc = S.discreet;
  const subInv = document.getElementById('hm-inv').checked;
  const incExt = document.getElementById('hm-ext').checked;
  const showAll = document.getElementById('hm-all').checked;
  const minCfgYr = parseInt(S.model.config.ANY_INICI_HEATMAP || '2021', 10);

  const ms = movsByProc(S.model, S.proc);
  const mat = {};

  ms.forEach(m => {
    if (!showAll && m.any < minCfgYr) return;
    const tNorm = normKey(m.tipus);
    if (tNorm === 'traspas propi' || tNorm === 'reemborsable') return;
    if (tNorm === 'traspas comu' && S.proc === 'Tots') return;
    if (tNorm === 'inversio' && !subInv) return;
    if (m.exc === 'Extraordinari' && !incExt) return;

    if (!mat[m.any]) {
      mat[m.any] = {
        vals: Array(12).fill(0),
        ids: Array.from({ length: 12 }, () => []),
        yearIds: []
      };
    }
    mat[m.any].vals[m.mes - 1] += m.imp;
    mat[m.any].ids[m.mes - 1].push(m.id);
    mat[m.any].yearIds.push(m.id);
  });

  const yrs = Object.keys(mat).map(Number).sort((a, b) => b - a);
  let html = `<table><thead><tr><th>Any</th>${MESOS.map(m => `<th class="num">${m}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>`;

  yrs.forEach(y => {
    const row = mat[y];
    const tot = row.vals.reduce((a, b) => a + b, 0);
    const yDrill = H.registerDrill(`Balanç Anual ${y} (${S.proc})`, row.yearIds);

    html += `<tr><td class="hm-yr">${y}</td>`;
    row.vals.forEach((v, idx) => {
      const hasM = row.ids[idx].length > 0;
      const alpha = !hasM || Math.abs(v) < 0.5 ? 0 : Math.min(0.45, Math.max(0.09, Math.abs(v) / 5500));
      const bg = v > 0.5 ? `rgba(22, 163, 74, ${alpha})` : (v < -0.5 ? `rgba(220, 38, 38, ${alpha})` : 'transparent');
      const dKey = hasM ? H.registerDrill(`Detall ${MESOS[idx]} ${y} (${S.proc})`, row.ids[idx]) : '';
      html += `<td class="hm-cell" style="background:${bg}" ${dKey ? `data-drill="${dKey}"` : ''}>${!hasM ? '—' : fmtEur(v, 0, disc)}</td>`;
    });
    html += `<td class="hm-cell num ${tot >= 0 ? 'pos' : 'neg'}" style="font-weight:800;" data-drill="${yDrill}">${fmtEur(tot, 0, disc)}</td></tr>`;
  });

  html += `</tbody></table>`;
  document.getElementById('heatmap-box').innerHTML = html;
}

function renderTresoreria() {
  if (!S?.model) return;
  const disc = S.discreet;
  const today = S.model.today;
  const showInact = S.showInactiveAcc;
  const sortBy = S.tresSort || 'saldo';
  const wasZeroOpen = document.getElementById('det-zero-accs')?.open || false;

  const accs = {};
  S.model.entitats.forEach(e => {
    if (normKey(e.rol) === 'pont') return;
    if (S.proc !== 'Tots' && e.procedencia !== S.proc) return;
    const k = entKey(e.procedencia, e.entitat);
    accs[k] = {
      proc: e.procedencia,
      ent: e.entitat,
      activa: e.activa !== false,
      icona: e.icona || '🏦',
      avui: 0,
      net: 0,
      ids: []
    };
  });

  const creditPend = [];
  const allReimb = [];

  movsByProc(S.model, S.proc).forEach(m => {
    const k = entKey(m.proc, m.ent);
    const eMeta = S.model.entMap[k] || {};
    if (normKey(eMeta.rol) !== 'pont') {
      if (!accs[k]) {
        accs[k] = {
          proc: m.proc,
          ent: m.ent,
          activa: eMeta.activa !== false,
          icona: eMeta.icona || '🏦',
          avui: 0,
          net: 0,
          ids: []
        };
      }
      accs[k].net += m.imp;
      accs[k].ids.push(m.id);
      const settledToday = m.credit ? (m.credit <= today) : (m.dMov <= today);
      if (settledToday) accs[k].avui += m.imp;
    }

    if (m.credit && m.credit > today) creditPend.push(m);
    if (normKey(m.tipus) === 'reemborsable') allReimb.push(m);
  });

  const visibleAccs = Object.values(accs).filter(a => showInact ? true : a.activa);
  visibleAccs.sort((a, b) => {
    if (sortBy === 'compte') return a.ent.localeCompare(b.ent, 'ca') || a.proc.localeCompare(b.proc, 'ca');
    if (sortBy === 'persona') return a.proc.localeCompare(b.proc, 'ca') || (b.avui - a.avui);
    return (b.avui - a.avui) || a.ent.localeCompare(b.ent, 'ca');
  });

  const sumAvui = visibleAccs.reduce((s, a) => s + a.avui, 0);
  const sumNet = visibleAccs.reduce((s, a) => s + a.net, 0);

  const activeBalAccs = visibleAccs.filter(a => Math.abs(a.avui) >= 0.005 || Math.abs(a.net) >= 0.005);
  const zeroBalAccs = visibleAccs.filter(a => Math.abs(a.avui) < 0.005 && Math.abs(a.net) < 0.005);

  const renderAccRow = (a) => {
    const dKey = H.registerDrill(`Compte: ${a.ent} (${a.proc})`, a.ids, { preserveSign: true });
    const diffComp = Math.abs(a.net - a.avui) >= 0.01;
    return `
      <div class="acc-row clickable" data-drill="${dKey}">
        <div class="acc-meta">
          <div class="acc-title">${esc(a.icona)} ${esc(a.ent)} ${!a.activa ? '<span class="badge">Inactiu</span>' : ''}</div>
          <div class="acc-sub">${esc(a.proc)} · ${a.ids.length} movs</div>
        </div>
        <div class="acc-amounts">
          <div class="acc-avui ${a.avui < -0.01 ? 'neg' : ''}">${fmtEur(a.avui, 2, disc)}</div>
          <div class="acc-net">${diffComp ? `Compromès: ${fmtEur(a.net, 2, disc)}` : 'Sense pendents'}</div>
        </div>
      </div>
    `;
  };

  const zeroDrawerHtml = zeroBalAccs.length ? `
    <details class="panel zero-acc-panel" id="det-zero-accs" ${wasZeroOpen ? 'open' : ''}>
      <summary>
        <span>🏦 Comptes a 0,00 € (${zeroBalAccs.length})</span>
        <span class="kpi-lbl">${fmtEur(0, 2, disc)} ▾</span>
      </summary>
      <div class="acc-list" style="margin-top:8px;">
        ${zeroBalAccs.map(renderAccRow).join('')}
      </div>
    </details>
  ` : '';

  const saldosHtml = `
    <div class="acc-list">
      ${activeBalAccs.map(renderAccRow).join('')}
      <div class="acc-row acc-total">
        <div class="acc-meta">
          <div class="acc-title">Total liquiditat</div>
          <div class="acc-sub">Saldo banc avui / Compromès final</div>
        </div>
        <div class="acc-amounts">
          <div class="acc-avui">${fmtEur(sumAvui, 2, disc)}</div>
          <div class="acc-net" style="font-weight:700;">${fmtEur(sumNet, 2, disc)}</div>
        </div>
      </div>
    </div>
    ${zeroDrawerHtml}
  `;
  document.getElementById('saldos-box').innerHTML = saldosHtml;

  const wasCredOpen = document.getElementById('det-credit')?.open || false;
  const wasReimbOpen = document.getElementById('det-reimb')?.open || false;

  const totCred = creditPend.reduce((s, m) => s + m.imp, 0);
  const credGroups = {};
  creditPend.forEach(m => {
    const k = `${m.credit}||${entKey(m.proc, m.ent)}`;
    if (!credGroups[k]) credGroups[k] = { credit: m.credit, proc: m.proc, ent: m.ent, sum: 0, ids: [] };
    credGroups[k].sum += m.imp;
    credGroups[k].ids.push(m.id);
  });
  const credList = Object.values(credGroups).sort((a, b) =>
    a.credit.localeCompare(b.credit) || a.proc.localeCompare(b.proc, 'ca') || (a.sum - b.sum)
  );
  const dAllCred = H.registerDrill('Tots els moviments a crèdit pendents', creditPend.map(x => x.id), { preserveSign: true });

  const credHtml = `
    <details class="panel" id="det-credit" ${wasCredOpen ? 'open' : ''}>
      <summary>
        <span>💳 Crèdit pendent de càrrec (${creditPend.length})</span>
        <span class="${totCred < -0.01 ? 'neg' : ''}" style="font-variant-numeric:tabular-nums;">${fmtEur(totCred, 2, disc)}</span>
      </summary>
      <div style="margin-top:8px;">
        ${credList.map(g => {
          const dKey = H.registerDrill(`Crèdit ${g.credit} · ${g.proc} (${g.ent})`, g.ids, { preserveSign: true });
          return `
            <div class="pend-row clickable" data-drill="${dKey}">
              <span class="pend-lbl"><b>${esc(g.credit)}</b> · <span class="badge">${esc(g.proc)}</span> ${esc(g.ent)} <span class="kpi-lbl" style="display:inline;">(${g.ids.length})</span></span>
              <span class="pend-val ${g.sum < 0 ? 'neg' : 'pos'}">${fmtEur(g.sum, 2, disc)}</span>
            </div>
          `;
        }).join('') || '<div class="kpi-lbl">Cap càrrec a crèdit pendent.</div>'}
        ${creditPend.length > 1 ? `<button type="button" class="btn-soft" style="margin-top:8px;width:100%;" data-drill="${dAllCred}">Inspecciona tots els moviments a crèdit</button>` : ''}
      </div>
    </details>
  `;

  const scope = S.reimbScope || '12m';
  const cutoff12m = (() => {
    const dt = new Date(today + 'T00:00:00Z');
    dt.setUTCFullYear(dt.getUTCFullYear() - 1);
    return dt.toISOString().slice(0, 10);
  })();

  const reimbFiltered = allReimb.filter(m => {
    if (scope === '12m') return m.dVal >= cutoff12m;
    if (scope === 'any') return m.any === S.year;
    return true;
  });

  const totReimb = reimbFiltered.reduce((s, m) => s + m.imp, 0);
  const byCat = {};
  reimbFiltered.forEach(m => {
    const k = m.cat;
    if (!byCat[k]) byCat[k] = { cat: k, icona: m.icona, sum: 0, ids: [] };
    byCat[k].sum += m.imp;
    byCat[k].ids.push(m.id);
  });
  const catGroups = Object.values(byCat).sort((a, b) => a.sum - b.sum);
  const scopeLbl = scope === '12m' ? '12m' : (scope === 'any' ? String(S.year) : 'Històric');
  const dAllReimb = H.registerDrill(`Reemborsables (${scopeLbl})`, reimbFiltered.map(x => x.id), {
    defaultView: 'resum',
    defaultGroupBy: 'coment',
    preserveSign: true
  });

  const reimbHtml = `
    <details class="panel" id="det-reimb" ${wasReimbOpen ? 'open' : ''}>
      <summary>
        <span>🧾 Reemborsables (${scopeLbl})</span>
        <span class="${totReimb < -0.05 ? 'warn' : 'pos'}" style="font-variant-numeric:tabular-nums;">${fmtEur(totReimb, 2, disc)}</span>
      </summary>
      <div style="margin-top:9px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;gap:6px;flex-wrap:wrap;">
          <span class="kpi-lbl">Abast temporal (net familiar):</span>
          <div class="seg-pills">
            <button type="button" class="seg-btn ${scope === '12m' ? 'active' : ''}" data-reimb-scope="12m">Últims 12m</button>
            <button type="button" class="seg-btn ${scope === 'any' ? 'active' : ''}" data-reimb-scope="any">Any ${S.year}</button>
            <button type="button" class="seg-btn ${scope === 'all' ? 'active' : ''}" data-reimb-scope="all">Tot 2014+</button>
          </div>
        </div>
        ${catGroups.map(g => {
          const dKey = H.registerDrill(`${g.cat} (${scopeLbl})`, g.ids, { defaultView: 'resum', defaultGroupBy: 'coment', preserveSign: true });
          return `
            <div class="pend-row clickable" data-drill="${dKey}">
              <span class="pend-lbl">${esc(g.icona)} <b>${esc(g.cat)}</b> <span class="kpi-lbl" style="display:inline;">(${g.ids.length} movs)</span></span>
              <span class="pend-val ${g.sum < -0.05 ? 'neg' : 'pos'}">${fmtEur(g.sum, 2, disc)}</span>
            </div>
          `;
        }).join('') || '<div class="kpi-lbl">Cap moviment reemborsable en aquest període.</div>'}
        ${reimbFiltered.length ? `<button type="button" class="btn-soft" style="margin-top:8px;width:100%;" data-drill="${dAllReimb}">Desglossa per viatge / comentari / persona ↗</button>` : ''}
      </div>
    </details>
  `;

  const pendBox = document.getElementById('pendents-box');
  pendBox.innerHTML = credHtml + reimbHtml;

  pendBox.querySelectorAll('[data-reimb-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      S.reimbScope = btn.dataset.reimbScope;
      const det = document.getElementById('det-reimb');
      if (det) det.open = true;
      renderTresoreria();
    });
  });
}

function shiftYM(ym, deltaMonths) {
  let y = parseInt(ym.slice(0, 4), 10);
  let m = parseInt(ym.slice(5, 7), 10) + deltaMonths;
  while (m <= 0) { m += 12; y--; }
  while (m > 12) { m -= 12; y++; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function renderLiqChart() {
  const disc = S.discreet;
  const scope = S.liqScope || 'tot';

  document.querySelectorAll('[data-liq-scope]').forEach(b => {
    b.classList.toggle('active', b.dataset.liqScope === scope);
  });

  const ms = movsByProc(S.model, S.proc).filter(m => {
    const eMeta = S.model.entMap[entKey(m.proc, m.ent)] || {};
    return normKey(eMeta.rol) !== 'pont';
  });

  const byYM = {};
  ms.forEach(m => {
    if (m.ym) byYM[m.ym] = (byYM[m.ym] || 0) + m.imp;
  });
  const rawYMs = Object.keys(byYM).sort();

  if (!rawYMs.length) {
    document.getElementById('liq-end-lbl').textContent = '';
    H.drawChart('chart-liq', {
      type: 'line',
      data: { labels: [], datasets: [] },
      options: { responsive: true, maintainAspectRatio: false }
    });
    return;
  }

  const todayYM = S.model.today.slice(0, 7);
  const todayYr = parseInt(todayYM.slice(0, 4), 10);
  const minYM = rawYMs[0];
  const maxDataYM = rawYMs[rawYMs.length - 1];
  const maxTimelineYM = [maxDataYM, todayYM, `${S.year}-12`].sort()[2];

  const allYMs = [];
  const cumMap = {};
  let acc = 0;
  let cur = minYM;
  while (cur <= maxTimelineYM) {
    acc += byYM[cur] || 0;
    cumMap[cur] = acc;
    allYMs.push(cur);
    cur = shiftYM(cur, 1);
  }

  const selYM = `${S.year}-${String(S.month).padStart(2, '0')}`;
  const anchorYM = S.year < todayYr ? selYM : (S.year > todayYr ? selYM : todayYM);

  let startYM = minYM;
  let endYM = maxDataYM > todayYM ? maxDataYM : todayYM;

  if (scope === '12m') {
    endYM = anchorYM;
    startYM = shiftYM(anchorYM, -11);
  } else if (scope === '24m') {
    endYM = anchorYM;
    startYM = shiftYM(anchorYM, -23);
  } else if (scope === '5a') {
    endYM = anchorYM;
    startYM = shiftYM(anchorYM, -59);
  } else if (scope === 'any') {
    startYM = `${S.year}-01`;
    endYM = S.year === todayYr ? todayYM : `${S.year}-12`;
  }

  if (startYM < minYM) startYM = minYM;
  if (endYM < startYM) endYM = startYM;

  const visYMs = allYMs.filter(ym => ym >= startYM && ym <= endYM);
  const pts = visYMs.map(ym => Math.round(cumMap[ym] || 0));

  const prevYM = shiftYM(visYMs[0], -1);
  const baseBefore = cumMap[prevYM] || 0;
  const endBal = cumMap[visYMs[visYMs.length - 1]] || 0;
  const delta = endBal - baseBefore;

  const lblEl = document.getElementById('liq-end-lbl');
  if (scope === 'tot') {
    lblEl.innerHTML = `Acumulat: <b>${fmtEur(endBal, 0, disc)}</b>`;
  } else {
    lblEl.innerHTML = `Saldo: <b>${fmtEur(endBal, 0, disc)}</b> <span class="${delta >= 0 ? 'pos' : 'neg'}">(${!disc && delta > 0 ? '+' : ''}${fmtEur(delta, 0, disc)})</span>`;
  }

  const labels = visYMs.length <= 24
    ? visYMs.map(ym => `${MESOS[parseInt(ym.slice(5, 7), 10) - 1]} ${ym.slice(2, 4)}`)
    : visYMs;

  H.drawChart('chart-liq', {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Liquiditat acumulada',
        data: pts,
        borderColor: '#0f766e',
        backgroundColor: 'rgba(15, 118, 110, 0.14)',
        fill: true,
        pointRadius: visYMs.length <= 24 ? 2.5 : 0,
        pointHitRadius: 10,
        borderWidth: 2.3,
        tension: 0.22
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { ticks: { maxTicksLimit: 12 } } }
    }
  });
}
