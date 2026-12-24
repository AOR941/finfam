/**
 * FINANCES FAMILIARS v0.4 — js/ui-drawer.js
 * Inspector multinivell progressiu (Grup -> Categoria -> Moviments, amb agrupació per Concepte,
 * botó Enrere + fil d'Ariadna, focus en Despeses i filtres unificats) i Control de Conciliació.
 */

import { MESOS, esc, fmtEur, normKey, entKey, getLevelIcon, calcConciliacio } from './engine.js';

let S = null;
let D = {
  mode: 'movs', // 'movs' | 'conc'
  title: '',
  baseList: [],
  hasMixedSigns: false,
  signMode: 'all', // 'exp' | 'inc' | 'all'
  view: 'resum', // 'resum' | 'movs'
  groupBy: 'grup', // 'grup' | 'cat' | 'concepte' | 'compte' | 'coment'
  navStack: [],
  // Filtres de navegació (drill-down)
  fGrup: '',
  fCat: '',
  fConcepte: '',
  fConcepteLabel: '',
  fCompte: '',
  fCompteLabel: '',
  fComent: '',
  // Subfiltres transversals d'usuari
  showMoreFilters: false,
  fProc: '',
  fProj: '',
  fExc: '',
  q: '',
  sort: 'date_desc',
  limit: 60,
  showZeroConc: false,
  concScope: 'years',
  returnToConc: null
};

export function initDrawer(state) {
  S = state;
  const bg = document.getElementById('drawer-bg');
  const closeBtn = document.getElementById('btn-close-drawer');
  const backBtn = document.getElementById('btn-back-drawer');

  bg.addEventListener('click', (e) => {
    if (e.target === bg) closeDrawer();
  });
  closeBtn.addEventListener('click', closeDrawer);
  if (backBtn) {
    backBtn.addEventListener('click', () => stepBackDrawer());
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bg.classList.contains('open')) closeDrawer();
  });
}

export function closeDrawer() {
  document.getElementById('drawer-bg').classList.remove('open');
}

function syncBackButton() {
  const backBtn = document.getElementById('btn-back-drawer');
  if (!backBtn) return;
  const canGoBack = D.mode === 'movs' && (D.navStack.length > 0 || Boolean(D.returnToConc));
  backBtn.classList.toggle('hidden', !canGoBack);
}

function snapshotNavState(crumbLabel) {
  return {
    crumbLabel,
    view: D.view,
    groupBy: D.groupBy,
    fGrup: D.fGrup,
    fCat: D.fCat,
    fConcepte: D.fConcepte,
    fConcepteLabel: D.fConcepteLabel,
    fCompte: D.fCompte,
    fCompteLabel: D.fCompteLabel,
    fComent: D.fComent
  };
}

function restoreNavSnapshot(snap) {
  D.view = snap.view;
  D.groupBy = snap.groupBy;
  D.fGrup = snap.fGrup;
  D.fCat = snap.fCat;
  D.fConcepte = snap.fConcepte;
  D.fConcepteLabel = snap.fConcepteLabel;
  D.fCompte = snap.fCompte;
  D.fCompteLabel = snap.fCompteLabel;
  D.fComent = snap.fComent;
  D.limit = 60;
}

function stepBackDrawer() {
  if (!D.navStack.length) {
    if (D.returnToConc) {
      openConciliacioDrawer(D.returnToConc.showZero, D.returnToConc.scope);
    }
    return;
  }
  const prev = D.navStack.pop();
  restoreNavSnapshot(prev);
  renderMovsDrawerBody();
}

function jumpToStackIndex(idx) {
  if (idx < 0 || idx >= D.navStack.length) return;
  const target = D.navStack[idx];
  D.navStack = D.navStack.slice(0, idx);
  restoreNavSnapshot(target);
  renderMovsDrawerBody();
}

/* ======================== TAULA / TARGETES REUTILITZABLES ======================== */

export function renderMovementsBlock(list, discreet, sortKey = '', interactiveHeaders = false) {
  if (!list.length) {
    return `<div class="kpi-lbl" style="padding:14px 4px;">Cap moviment coincideix amb els filtres actuals.</div>`;
  }

  const arrow = (colAsc, colDesc) => {
    if (!interactiveHeaders) return '';
    if (sortKey === colDesc) return ' ↓';
    if (sortKey === colAsc) return ' ↑';
    return '';
  };

  const thAttr = (key) => interactiveHeaders ? `class="clickable" data-drw-th="${key}"` : '';
  const thNumAttr = (key) => interactiveHeaders ? `class="num clickable" data-drw-th="${key}"` : 'class="num"';

  const tableHtml = `
    <div class="tbl-wrap desktop-mov-tbl">
      <table>
        <thead>
          <tr>
            <th ${thAttr('date')}>Data Valor${arrow('date_asc', 'date_desc')}</th>
            <th>Diari / Entitat</th>
            <th ${thAttr('conc')}>Concepte${arrow('conc_asc', 'conc_desc')}</th>
            <th ${thAttr('cat')}>Categoria${arrow('cat_asc', 'cat_desc')}</th>
            <th>Etiquetes</th>
            <th ${thNumAttr('imp')}>Import${arrow('imp_asc', 'imp_abs')}</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(m => `
            <tr>
              <td style="white-space:nowrap;">${esc(m.dVal)}</td>
              <td style="white-space:nowrap;"><span class="badge">${esc(m.proc)}</span> ${esc(m.ent)}</td>
              <td>
                <b>${esc(m.concepte || '—')}</b>
                ${m.coment ? `<div style="font-size:11.5px;color:var(--muted);">${esc(m.coment)}</div>` : ''}
              </td>
              <td>${esc(m.icona)} ${esc(m.cat)}${m.unknownCat ? ' <span class="badge warn" title="Categoria no trobada al Diccionari">?</span>' : ''}</td>
              <td>
                ${m.proj ? `<span class="badge">${esc(m.proj)}</span> ` : ''}
                ${m.exc ? `<span class="badge warn">${esc(m.exc)}</span>` : ''}
              </td>
              <td class="num ${m.imp >= 0 ? 'pos' : ''}"><b>${fmtEur(m.imp, 2, discreet)}</b></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  const cardsHtml = `
    <div class="mov-cards">
      ${list.map(m => `
        <div class="mov-card">
          <div class="mov-c-left">
            <div class="mov-c-title">${esc(m.concepte || m.cat)}</div>
            ${m.coment ? `<div class="mov-c-sub">${esc(m.coment)}</div>` : ''}
            <div class="mov-c-tags">
              <span class="badge">${esc(m.icona)} ${esc(m.cat)}${m.unknownCat ? ' ?' : ''}</span>
              <span class="badge">${esc(m.proc)} · ${esc(m.ent)}</span>
              ${m.proj ? `<span class="badge">${esc(m.proj)}</span>` : ''}
              ${m.exc ? `<span class="badge warn">${esc(m.exc)}</span>` : ''}
            </div>
          </div>
          <div class="mov-c-right">
            <div class="mov-c-amt ${m.imp >= 0 ? 'pos' : ''}">${fmtEur(m.imp, 2, discreet)}</div>
            <div class="mov-c-date">${esc(m.dVal)}</div>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  return tableHtml + cardsHtml;
}

/* ======================== INSPECTOR MULTINIVELL DE MOVIMENTS ======================== */

function chooseInitialGrouping(list, opts = {}) {
  if (opts.defaultView === 'movs' || list.length <= 2) {
    return { view: 'movs', groupBy: opts.defaultGroupBy || 'cat' };
  }
  if (opts.defaultGroupBy) {
    return { view: 'resum', groupBy: opts.defaultGroupBy };
  }
  const grups = new Set(list.map(m => m.grup || 'Sense grup'));
  if (grups.size > 1) return { view: 'resum', groupBy: 'grup' };
  const cats = new Set(list.map(m => m.cat || 'Sense categoria'));
  if (cats.size > 1) return { view: 'resum', groupBy: 'cat' };
  return { view: 'movs', groupBy: 'concepte' };
}

export function openMovsDrawer(title, ids, opts = {}) {
  if (!S?.model) return;
  const idSet = new Set(ids || []);
  const baseList = S.model.movs.filter(m => idSet.has(m.id));

  const hasPos = baseList.some(m => m.imp > 0.005);
  const hasNeg = baseList.some(m => m.imp < -0.005);
  const hasMixedSigns = hasPos && hasNeg;
  const signMode = (hasMixedSigns && !opts.preserveSign) ? 'exp' : 'all';

  const signFiltered = baseList.filter(m => {
    if (signMode === 'exp') return m.imp < -0.005;
    if (signMode === 'inc') return m.imp > 0.005;
    return true;
  });

  const initLevel = chooseInitialGrouping(signFiltered, opts);

  D = {
    mode: 'movs',
    title,
    baseList,
    hasMixedSigns,
    signMode,
    view: initLevel.view,
    groupBy: initLevel.groupBy,
    navStack: [],
    fGrup: '',
    fCat: '',
    fConcepte: '',
    fConcepteLabel: '',
    fCompte: '',
    fCompteLabel: '',
    fComent: '',
    showMoreFilters: false,
    fProc: '',
    fProj: '',
    fExc: '',
    q: '',
    sort: opts.defaultSort || 'date_desc',
    limit: 60,
    showZeroConc: false,
    concScope: D.concScope || 'years',
    returnToConc: opts.returnToConc || null
  };

  document.getElementById('drawer-title').textContent = title;
  renderMovsDrawerBody();
  document.getElementById('drawer-bg').classList.add('open');
}

function matchesUserSubfilters(m) {
  if (D.fProc && m.proc !== D.fProc) return false;
  if (D.fProj && (m.proj || '(Sense projecte)') !== D.fProj) return false;
  if (D.fExc && (m.exc || 'Operatiu') !== D.fExc) return false;
  const qNorm = D.q.trim().toLowerCase();
  if (qNorm) {
    const hay = `${m.concepte} ${m.coment} ${m.ent} ${m.cat} ${m.grup} ${m.proj}`.toLowerCase();
    if (!hay.includes(qNorm)) return false;
  }
  return true;
}

function matchesDrillPath(m) {
  if (D.fGrup && (m.grup || 'Sense grup') !== D.fGrup) return false;
  if (D.fCat && m.cat !== D.fCat) return false;
  if (D.fConcepte) {
    const cKey = normKey((m.concepte || '').trim() || '(Sense concepte)');
    if (cKey !== D.fConcepte) return false;
  }
  if (D.fCompte && `${m.proc}||${m.ent}` !== D.fCompte) return false;
  if (D.fComent && (m.coment || m.proj || '(Sense comentari)') !== D.fComent) return false;
  return true;
}

function getFilteredDrawerMovs(ignoreSign = false) {
  const filtered = D.baseList.filter(m => {
    if (!matchesDrillPath(m)) return false;
    if (!matchesUserSubfilters(m)) return false;
    if (!ignoreSign) {
      if (D.signMode === 'exp' && m.imp >= -0.005) return false;
      if (D.signMode === 'inc' && m.imp <= 0.005) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    switch (D.sort) {
      case 'date_asc': return a.dVal.localeCompare(b.dVal) || (a.id - b.id);
      case 'imp_abs': return Math.abs(b.imp) - Math.abs(a.imp);
      case 'imp_asc': return Math.abs(a.imp) - Math.abs(b.imp);
      case 'cat_asc': return a.cat.localeCompare(b.cat, 'ca') || b.dVal.localeCompare(a.dVal);
      case 'cat_desc': return b.cat.localeCompare(a.cat, 'ca') || b.dVal.localeCompare(a.dVal);
      case 'conc_asc': return (a.concepte || '').localeCompare(b.concepte || '', 'ca');
      case 'conc_desc': return (b.concepte || '').localeCompare(a.concepte || '', 'ca');
      case 'date_desc':
      default:
        return b.dVal.localeCompare(a.dVal) || (b.id - a.id);
    }
  });

  return filtered;
}

function buildSummaryBuckets(list) {
  const buckets = {};

  list.forEach(m => {
    let id = '';
    let label = '';
    let icon = '';

    if (D.groupBy === 'grup') {
      id = m.grup || 'Sense grup';
      icon = getLevelIcon(S.model, 'grup', id);
      label = id;
    } else if (D.groupBy === 'cat') {
      id = m.cat || 'Sense categoria';
      icon = m.icona || getLevelIcon(S.model, 'cat', id);
      label = id;
    } else if (D.groupBy === 'concepte') {
      const raw = (m.concepte || '').trim() || '(Sense concepte)';
      id = normKey(raw);
      icon = '🏪';
      label = raw;
    } else if (D.groupBy === 'compte') {
      id = `${m.proc}||${m.ent}`;
      icon = S.model.entMap?.[id]?.icona || S.model.entMap?.[entKey(m.proc, m.ent)]?.icona || '🏦';
      label = `${m.proc} · ${m.ent}`;
    } else {
      id = m.coment || m.proj || '(Sense comentari)';
      icon = '💬';
      label = id;
    }

    if (!buckets[id]) {
      buckets[id] = { id, label, icon, count: 0, net: 0, labelCounts: {} };
    }
    buckets[id].count++;
    buckets[id].net += m.imp;
    buckets[id].labelCounts[label] = (buckets[id].labelCounts[label] || 0) + 1;
  });

  const rows = Object.values(buckets).map(b => {
    if (D.groupBy === 'concepte') {
      let bestLbl = b.label;
      let bestCnt = -1;
      Object.entries(b.labelCounts).forEach(([lbl, cnt]) => {
        if (cnt > bestCnt) { bestCnt = cnt; bestLbl = lbl; }
      });
      b.label = bestLbl;
    }
    return b;
  });

  rows.sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  return rows;
}

function getCurrentFocusLabel() {
  if (D.fComent) return `💬 ${D.fComent}`;
  if (D.fCompteLabel) return `🏦 ${D.fCompteLabel}`;
  if (D.fConcepteLabel) return `🏪 ${D.fConcepteLabel}`;
  if (D.fCat) return `${getLevelIcon(S.model, 'cat', D.fCat)} ${D.fCat}`;
  if (D.fGrup) return `${getLevelIcon(S.model, 'grup', D.fGrup)} ${D.fGrup}`;
  return 'Inici';
}

function renderBreadcrumbsHtml() {
  if (!D.navStack.length) return '';
  const crumbs = D.navStack.map((snap, idx) =>
    `<button type="button" class="crumb-btn" data-crumb-idx="${idx}">${esc(snap.crumbLabel)}</button>`
  );
  crumbs.push(`<span class="crumb-curr">${esc(getCurrentFocusLabel())}</span>`);
  return `
    <div class="drw-breadcrumbs">
      <button type="button" class="btn-back-inline" id="drw-inline-back" title="Torna al nivell anterior">← Enrere</button>
      <div class="crumb-trail">${crumbs.join('<span class="crumb-sep">›</span>')}</div>
    </div>
  `;
}

function renderMovsDrawerBody() {
  syncBackButton();
  const container = document.getElementById('drawer-body');
  const disc = S.discreet;

  const allSignList = getFilteredDrawerMovs(true);
  let allPos = 0, allNeg = 0;
  allSignList.forEach(m => {
    if (m.imp >= 0) allPos += m.imp;
    else allNeg += m.imp;
  });
  const allNet = allPos + allNeg;

  const list = getFilteredDrawerMovs(false);

  const activeSecCount = [D.fProc, D.fProj, D.fExc].filter(Boolean).length;
  const hasUserFilters = Boolean(activeSecCount > 0 || D.q.trim());

  let html = '';

  // 1. Commutador Despeses / Ingressos / Tot quan el conjunt barreja signes
  if (D.hasMixedSigns) {
    html += `
      <div class="seg-pills drw-sign-bar">
        <button type="button" class="seg-btn ${D.signMode === 'exp' ? 'active' : ''}" data-drw-sign="exp">
          💸 Despeses (${fmtEur(Math.abs(allNeg), 0, disc)})
        </button>
        <button type="button" class="seg-btn ${D.signMode === 'inc' ? 'active' : ''}" data-drw-sign="inc">
          💰 Ingressos (${fmtEur(allPos, 0, disc)})
        </button>
        <button type="button" class="seg-btn ${D.signMode === 'all' ? 'active' : ''}" data-drw-sign="all">
          ⚖️ Tot (${fmtEur(allNet, 0, disc)})
        </button>
      </div>
    `;
  }

  // 2. Franja resum numèrica adaptada al focus actiu
  if (D.signMode === 'exp') {
    const expTot = list.reduce((s, m) => s + Math.abs(m.imp), 0);
    const avgMov = list.length ? expTot / list.length : 0;
    html += `
      <div class="drw-stats drw-stats-3">
        <div class="drw-stat">
          <div class="drw-stat-lbl">Despesa seleccionada</div>
          <div class="drw-stat-val neg">${fmtEur(expTot, 2, disc)}</div>
        </div>
        <div class="drw-stat">
          <div class="drw-stat-lbl">Mitjana / apunt</div>
          <div class="drw-stat-val">${fmtEur(avgMov, 2, disc)}</div>
        </div>
        <div class="drw-stat">
          <div class="drw-stat-lbl">Moviments</div>
          <div class="drw-stat-val">${list.length}</div>
        </div>
      </div>
    `;
  } else if (D.signMode === 'inc') {
    const incTot = list.reduce((s, m) => s + m.imp, 0);
    const avgMov = list.length ? incTot / list.length : 0;
    html += `
      <div class="drw-stats drw-stats-3">
        <div class="drw-stat">
          <div class="drw-stat-lbl">Ingrés seleccionat</div>
          <div class="drw-stat-val pos">${fmtEur(incTot, 2, disc)}</div>
        </div>
        <div class="drw-stat">
          <div class="drw-stat-lbl">Mitjana / apunt</div>
          <div class="drw-stat-val">${fmtEur(avgMov, 2, disc)}</div>
        </div>
        <div class="drw-stat">
          <div class="drw-stat-lbl">Moviments</div>
          <div class="drw-stat-val">${list.length}</div>
        </div>
      </div>
    `;
  } else {
    let sumPos = 0, sumNeg = 0;
    list.forEach(m => { if (m.imp >= 0) sumPos += m.imp; else sumNeg += m.imp; });
    const net = sumPos + sumNeg;
    html += `
      <div class="drw-stats">
        <div class="drw-stat">
          <div class="drw-stat-lbl">Entrades (+)</div>
          <div class="drw-stat-val pos">${fmtEur(sumPos, 2, disc)}</div>
        </div>
        <div class="drw-stat">
          <div class="drw-stat-lbl">Sortides (-)</div>
          <div class="drw-stat-val neg">${fmtEur(sumNeg, 2, disc)}</div>
        </div>
        <div class="drw-stat">
          <div class="drw-stat-lbl">Balanç Net</div>
          <div class="drw-stat-val ${net >= 0 ? 'pos' : 'neg'}">${fmtEur(net, 2, disc)}</div>
        </div>
        <div class="drw-stat">
          <div class="drw-stat-lbl">Moviments</div>
          <div class="drw-stat-val">${list.length}</div>
        </div>
      </div>
    `;
  }

  // 3. Fil d'Ariadna (Breadcrumbs) per tornar fàcilment al pas anterior
  html += renderBreadcrumbsHtml();

  // 4. Barra unificada de vista + cerca + filtres
  const procs = [...new Set(D.baseList.map(m => m.proc))].filter(Boolean).sort();
  const projs = [...new Set(D.baseList.map(m => m.proj || '(Sense projecte)'))].sort();
  const hasRealProj = D.baseList.some(m => Boolean(m.proj));
  const excs = [...new Set(D.baseList.map(m => m.exc || 'Operatiu'))].sort();
  const canFilterMore = procs.length > 1 || (hasRealProj && projs.length > 1) || excs.length > 1;

  html += `
    <div class="drw-toolbar">
      <div class="seg-pills">
        <button type="button" class="seg-btn ${D.view === 'resum' ? 'active' : ''}" data-drw-view="resum">📊 Resum</button>
        <button type="button" class="seg-btn ${D.view === 'movs' ? 'active' : ''}" data-drw-view="movs">📋 Moviments (${list.length})</button>
      </div>
      <div class="drw-search-row">
        <input type="text" id="drw-q" class="drw-search-inp" value="${esc(D.q)}" placeholder="🔍 Cerca...">
        ${canFilterMore ? `
          <button type="button" id="drw-toggle-filters" class="btn-soft ${(D.showMoreFilters || activeSecCount > 0) ? 'active-filter-btn' : ''}">
            Filtres${activeSecCount > 0 ? ` (${activeSecCount})` : ''} ▾
          </button>
        ` : ''}
      </div>
    </div>
  `;

  if (canFilterMore && (D.showMoreFilters || activeSecCount > 0)) {
    html += `
      <div class="drw-filters">
        ${procs.length > 1 ? `
          <select id="drw-proc">
            <option value="">Tots els Diaris</option>
            ${procs.map(p => `<option value="${esc(p)}" ${D.fProc === p ? 'selected' : ''}>Diari: ${esc(p)}</option>`).join('')}
          </select>` : ''}
        ${hasRealProj && projs.length > 1 ? `
          <select id="drw-proj">
            <option value="">Tots els Projectes</option>
            ${projs.map(p => `<option value="${esc(p)}" ${D.fProj === p ? 'selected' : ''}>Proj: ${esc(p)}</option>`).join('')}
          </select>` : ''}
        ${excs.length > 1 ? `
          <select id="drw-exc">
            <option value="">Totes Excepcions</option>
            ${excs.map(x => `<option value="${esc(x)}" ${D.fExc === x ? 'selected' : ''}>Exc: ${esc(x)}</option>`).join('')}
          </select>` : ''}
      </div>
    `;
  }

  if (hasUserFilters) {
    const chips = [];
    if (D.fProc) chips.push(`<button type="button" class="pill clickable" data-clear-f="fProc">Diari: <b>${esc(D.fProc)}</b> ✕</button>`);
    if (D.fProj) chips.push(`<button type="button" class="pill clickable" data-clear-f="fProj">Proj: <b>${esc(D.fProj)}</b> ✕</button>`);
    if (D.fExc) chips.push(`<button type="button" class="pill clickable" data-clear-f="fExc">Exc: <b>${esc(D.fExc)}</b> ✕</button>`);
    if (D.q.trim()) chips.push(`<button type="button" class="pill clickable" data-clear-f="q">Cerca: <b>${esc(D.q)}</b> ✕</button>`);
    html += `<div style="display:flex;flex-wrap:wrap;gap:5px;">${chips.join('')}</div>`;
  }

  // 5. Contingut principal: Resum agrupat multinivell o Detall de moviments
  if (D.view === 'resum') {
    html += renderDrawerSummaryView(list, disc);
  } else {
    html += renderDrawerMovementsView(list, disc);
  }

  container.innerHTML = html;
  bindDrawerEvents(container, list);
}

function renderDrawerSummaryView(list, disc) {
  const rows = buildSummaryBuckets(list);
  const totalAbs = rows.reduce((s, r) => s + Math.abs(r.net), 0);
  const maxAbs = rows[0] ? Math.abs(rows[0].net) : 1;

  const groupAxes = [
    ['grup', '📁 Grup'],
    ['cat', '🏷️ Categoria'],
    ['concepte', '🏪 Concepte'],
    ['compte', '🏦 Compte'],
    ['coment', '💬 Comentari']
  ];

  const nextHint = D.groupBy === 'grup'
    ? 'Toca un grup per veure’n les categories:'
    : (D.groupBy === 'cat' ? 'Toca una categoria per veure’n els moviments:' : 'Toca una fila per veure’n els moviments:');

  return `
    <div class="drw-group-bar">
      <div class="seg-pills seg-wrap">
        ${groupAxes.map(([val, lbl]) => `
          <button type="button" class="seg-btn ${D.groupBy === val ? 'active' : ''}" data-drw-gaxis="${val}">${lbl}</button>
        `).join('')}
      </div>
      <span class="kpi-lbl">${nextHint}</span>
    </div>
    <div>
      ${rows.map((r, idx) => {
        const absVal = Math.abs(r.net);
        const wPct = maxAbs > 0 ? Math.max(2, Math.round((absVal / maxAbs) * 100)) : 0;
        const sharePct = totalAbs > 0 ? ((absVal / totalAbs) * 100).toFixed(1).replace('.', ',') + '%' : '0%';
        const showPositiveMag = D.signMode === 'exp' || D.signMode === 'inc';
        const displayNum = showPositiveMag ? absVal : r.net;
        const amtClass = D.signMode === 'inc' ? 'pos' : (D.signMode === 'exp' ? '' : (r.net >= 0 ? 'pos' : 'neg'));
        const barColor = (D.signMode === 'inc' || (D.signMode === 'all' && r.net >= 0)) ? 'var(--green)' : 'var(--accent)';

        return `
          <div class="sum-row" data-sum-idx="${idx}">
            <div class="sum-row-top">
              <span class="sum-row-title">
                <span>${esc(r.icon)}</span>
                <b>${esc(r.label)}</b>
                <span class="sum-row-meta">${r.count} ${r.count === 1 ? 'apunt' : 'apunts'}</span>
              </span>
              <span class="sum-row-right">
                <span class="badge">${sharePct}</span>
                <span class="${amtClass}" style="font-weight:800;font-variant-numeric:tabular-nums;">
                  ${fmtEur(displayNum, 2, disc)}
                </span>
                <span class="sum-chevron">›</span>
              </span>
            </div>
            <div class="prog-wrap" style="height:6px;margin-top:6px;">
              <div class="prog-bar" style="width:${wPct}%;background:${barColor}"></div>
            </div>
          </div>
        `;
      }).join('') || '<div class="kpi-lbl" style="padding:12px 2px;">Cap moviment per agrupar amb els filtres actuals.</div>'}
    </div>
  `;
}

function renderDrawerMovementsView(list, disc) {
  const slice = list.slice(0, D.limit);
  const rem = list.length - slice.length;

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <button type="button" class="btn-soft" id="drw-group-by-concept">🏪 Agrupa aquests moviments per Concepte</button>
      <select id="drw-sort" class="sel-sm" title="Ordenació">
        <option value="date_desc" ${D.sort === 'date_desc' ? 'selected' : ''}>Ord: Data (més recent)</option>
        <option value="date_asc" ${D.sort === 'date_asc' ? 'selected' : ''}>Ord: Data (més antic)</option>
        <option value="imp_abs" ${D.sort === 'imp_abs' ? 'selected' : ''}>Ord: Import (més gran)</option>
        <option value="imp_asc" ${D.sort === 'imp_asc' ? 'selected' : ''}>Ord: Import (més petit)</option>
        <option value="cat_asc" ${D.sort === 'cat_asc' ? 'selected' : ''}>Ord: Categoria (A–Z)</option>
        <option value="conc_asc" ${D.sort === 'conc_asc' ? 'selected' : ''}>Ord: Concepte (A–Z)</option>
      </select>
    </div>

    ${renderMovementsBlock(slice, disc, D.sort, true)}

    ${rem > 0 ? `<button type="button" id="drw-more" class="btn-soft" style="width:100%;padding:9px;">Mostra'n 60 més (${rem} restants)</button>` : ''}
  `;
}

function bindDrawerEvents(container, currentList) {
  // Commutador de signe (Despeses / Ingressos / Tot)
  container.querySelectorAll('[data-drw-sign]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextSign = btn.dataset.drwSign;
      if (D.signMode === nextSign) return;
      D.signMode = nextSign;
      D.navStack = [];
      D.fGrup = ''; D.fCat = ''; D.fConcepte = ''; D.fConcepteLabel = '';
      D.fCompte = ''; D.fCompteLabel = ''; D.fComent = '';
      const nextList = getFilteredDrawerMovs(false);
      const initLvl = chooseInitialGrouping(nextList);
      D.view = initLvl.view;
      D.groupBy = initLvl.groupBy;
      D.limit = 60;
      renderMovsDrawerBody();
    });
  });

  // Commutador Resum / Moviments
  container.querySelectorAll('[data-drw-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetView = btn.dataset.drwView;
      if (D.view === targetView) return;
      D.view = targetView;
      renderMovsDrawerBody();
    });
  });

  // Navegació Enrere i Breadcrumbs
  container.querySelector('#drw-inline-back')?.addEventListener('click', () => stepBackDrawer());
  container.querySelectorAll('[data-crumb-idx]').forEach(btn => {
    btn.addEventListener('click', () => jumpToStackIndex(Number(btn.dataset.crumbIdx)));
  });

  // Selector ràpid d'eix d'agrupació
  container.querySelectorAll('[data-drw-gaxis]').forEach(btn => {
    btn.addEventListener('click', () => {
      D.groupBy = btn.dataset.drwGaxis;
      renderMovsDrawerBody();
    });
  });

  // Botó des de Moviments per agrupar per Concepte
  container.querySelector('#drw-group-by-concept')?.addEventListener('click', () => {
    D.navStack.push(snapshotNavState(getCurrentFocusLabel()));
    D.view = 'resum';
    D.groupBy = 'concepte';
    renderMovsDrawerBody();
  });

  // Clic en una fila de Resum -> avança un esglaó (Grup -> Categoria -> Moviments)
  const sumRows = container.querySelectorAll('[data-sum-idx]');
  if (sumRows.length) {
    const ordered = buildSummaryBuckets(currentList);
    sumRows.forEach(el => {
      el.addEventListener('click', () => {
        const item = ordered[Number(el.dataset.sumIdx)];
        if (!item) return;

        D.navStack.push(snapshotNavState(getCurrentFocusLabel()));

        if (D.groupBy === 'grup') {
          D.fGrup = item.id;
          D.view = 'resum';
          D.groupBy = 'cat';
        } else if (D.groupBy === 'cat') {
          D.fCat = item.id;
          D.view = 'movs';
        } else if (D.groupBy === 'concepte') {
          D.fConcepte = item.id;
          D.fConcepteLabel = item.label;
          D.view = 'movs';
        } else if (D.groupBy === 'compte') {
          D.fCompte = item.id;
          D.fCompteLabel = item.label;
          D.view = 'movs';
        } else {
          D.fComent = item.id;
          D.view = 'movs';
        }
        D.limit = 60;
        renderMovsDrawerBody();
      });
    });
  }

  // Toggle panell de subfiltres
  container.querySelector('#drw-toggle-filters')?.addEventListener('click', () => {
    D.showMoreFilters = !D.showMoreFilters;
    renderMovsDrawerBody();
  });

  // Neteja individual de xips de subfiltre
  container.querySelectorAll('[data-clear-f]').forEach(btn => {
    btn.addEventListener('click', () => {
      const prop = btn.dataset.clearF;
      D[prop] = '';
      D.limit = 60;
      renderMovsDrawerBody();
    });
  });

  // Cerca en temps real preservant el cursor
  const inpQ = container.querySelector('#drw-q');
  if (inpQ) {
    inpQ.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      D.q = e.target.value;
      D.limit = 60;
      renderMovsDrawerBody();
      const nextInp = container.querySelector('#drw-q');
      if (nextInp) {
        nextInp.focus();
        try { nextInp.setSelectionRange(pos, pos); } catch { /* ignore */ }
      }
    });
  }

  const bindSel = (selId, prop) => {
    const el = container.querySelector(selId);
    if (el) {
      el.addEventListener('change', (e) => {
        D[prop] = e.target.value;
        D.limit = 60;
        renderMovsDrawerBody();
      });
    }
  };
  bindSel('#drw-proc', 'fProc');
  bindSel('#drw-proj', 'fProj');
  bindSel('#drw-exc', 'fExc');
  bindSel('#drw-sort', 'sort');

  // Ordenació clicant capçaleres de taula en escriptori
  container.querySelectorAll('[data-drw-th]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.drwTh;
      if (col === 'date') D.sort = D.sort === 'date_desc' ? 'date_asc' : 'date_desc';
      else if (col === 'imp') D.sort = D.sort === 'imp_abs' ? 'imp_asc' : 'imp_abs';
      else if (col === 'cat') D.sort = D.sort === 'cat_asc' ? 'cat_desc' : 'cat_asc';
      else if (col === 'conc') D.sort = D.sort === 'conc_asc' ? 'conc_desc' : 'conc_asc';
      renderMovsDrawerBody();
    });
  });

  const btnMore = container.querySelector('#drw-more');
  if (btnMore) {
    btnMore.addEventListener('click', () => {
      D.limit += 60;
      renderMovsDrawerBody();
    });
  }
}

/* ======================== DRAWER DE CONCILIACIÓ DE TRASPASSOS ======================== */

function fmtYMHuman(ym) {
  if (!ym || ym.length < 7) return ym || '';
  const yr = ym.slice(0, 4);
  const mo = parseInt(ym.slice(5, 7), 10);
  return `${MESOS[mo - 1] || ym.slice(5, 7)} ${yr}`;
}

export function openConciliacioDrawer(showZero = false, scope = '') {
  if (!S?.model) return;
  D.mode = 'conc';
  D.navStack = [];
  D.returnToConc = null;
  D.showZeroConc = showZero;
  if (scope === 'years' || scope === '12m') D.concScope = scope;
  else if (!D.concScope) D.concScope = 'years';
  syncBackButton();
  document.getElementById('drawer-title').textContent = '⚖️ Control de Conciliació de Traspassos';
  renderConciliacioBody();
  document.getElementById('drawer-bg').classList.add('open');
}

function renderConciliacioBody() {
  const container = document.getElementById('drawer-body');
  const conc = calcConciliacio(S.model);
  const disc = S.discreet;
  const is12m = D.concScope === '12m';

  const rowsToShow = is12m
    ? (D.showZeroConc ? conc.last12YMs : conc.nonZero12YMs)
    : (D.showZeroConc ? conc.allYears : conc.nonZeroYears);

  const totalCount = is12m ? conc.last12YMs.length : conc.allYears.length;
  const zeroLbl = is12m ? `Mostrar mesos a 0,00 € (${totalCount})` : `Mostrar anys a 0,00 € (${totalCount})`;

  let html = `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <p style="font-size:12.5px;color:var(--muted);">
        Verifica que els traspassos cap al Comú, els traspassos entre bancs propis i les entitats amb Rol = Pont sumin exactament 0,00 €. S'oculten per defecte les files quadrades.
      </p>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div class="seg-pills">
          <button type="button" class="seg-btn ${!is12m ? 'active' : ''}" data-conc-scope="years">📅 Per anys</button>
          <button type="button" class="seg-btn ${is12m ? 'active' : ''}" data-conc-scope="12m">🗓️ Últims 12 mesos</button>
        </div>
        <label class="chk-pill">
          <input type="checkbox" id="chk-conc-zeros" ${D.showZeroConc ? 'checked' : ''}>
          ${zeroLbl}
        </label>
      </div>
    </div>
  `;

  if (!rowsToShow.length) {
    html += `
      <div class="banner-info" style="background:var(--green-soft);color:var(--green);border:1px solid var(--green-border);margin-bottom:0;">
        ✓ Tots els traspassos i comptes pont ${is12m ? `dels últims 12 mesos (${totalCount} mesos revisats)` : `de tots els anys (${totalCount} anys revisats)`} quadren a 0,00 €!
      </div>
    `;
  } else {
    const footerTotals = is12m ? conc.col12Totals : conc.colTotals;
    const footerIds = is12m ? conc.col12Ids : conc.colIds;
    const footerLabel = is12m ? 'Total 12 mesos' : 'Total acumulat';
    const footerCode = is12m ? 'ALL12M' : 'ALL';

    html += `
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>${is12m ? 'Mes' : 'Any'}</th>
              ${conc.columns.map(c => `<th class="num">${esc(c.label)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rowsToShow.map(rk => {
              const rowMap = is12m ? conc.byYM[rk] : conc.byYear[rk];
              const rowTitle = is12m ? fmtYMHuman(rk) : String(rk);
              return `
                <tr>
                  <td style="white-space:nowrap;"><b>${esc(rowTitle)}</b></td>
                  ${conc.columns.map(c => {
                    const cell = rowMap?.[c.key];
                    const val = cell?.sum || 0;
                    const isZero = Math.abs(val) < 0.02;
                    if (isZero && !D.showZeroConc) {
                      return `<td class="num" style="color:var(--muted);">—</td>`;
                    }
                    const hasMovs = cell?.ids?.length > 0;
                    return `<td class="num ${isZero ? 'pos' : 'neg'} ${hasMovs ? 'clickable' : ''}"
                      ${hasMovs ? `data-conc-r="${esc(String(rk))}" data-conc-k="${esc(c.key)}" title="Toca per veure els ${cell.ids.length} moviments"` : ''}>
                      <b>${fmtEur(val, 2, disc)}</b>
                    </td>`;
                  }).join('')}
                </tr>
              `;
            }).join('')}
            <tr style="background:var(--surface-2);font-weight:800;">
              <td style="white-space:nowrap;">${footerLabel}</td>
              ${conc.columns.map(c => {
                const tot = footerTotals[c.key] || 0;
                const ok = Math.abs(tot) < 0.05;
                const ids = footerIds[c.key] || [];
                return `<td class="num ${ok ? 'pos' : 'neg'} ${ids.length ? 'clickable' : ''}"
                  ${ids.length ? `data-conc-r="${footerCode}" data-conc-k="${esc(c.key)}"` : ''}>
                  ${fmtEur(tot, 2, disc)}
                </td>`;
              }).join('')}
            </tr>
          </tbody>
        </table>
      </div>
      <div class="kpi-lbl">💡 Toca qualsevol import per obrir-ne els moviments implicats (amb ← podràs tornar aquí).</div>
    `;
  }

  container.innerHTML = html;

  container.querySelectorAll('[data-conc-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextScope = btn.dataset.concScope;
      if (D.concScope === nextScope) return;
      D.concScope = nextScope;
      renderConciliacioBody();
    });
  });

  const chk = container.querySelector('#chk-conc-zeros');
  if (chk) {
    chk.addEventListener('change', (e) => {
      D.showZeroConc = e.target.checked;
      renderConciliacioBody();
    });
  }

  container.querySelectorAll('[data-conc-k]').forEach(td => {
    td.addEventListener('click', () => {
      const rk = td.dataset.concR;
      const k = td.dataset.concK;
      const colLabel = conc.columns.find(c => c.key === k)?.label || k;
      const retOpts = { preserveSign: true, returnToConc: { showZero: D.showZeroConc, scope: D.concScope } };

      if (rk === 'ALL') {
        openMovsDrawer(`Conciliació Total: ${colLabel}`, conc.colIds[k] || [], retOpts);
      } else if (rk === 'ALL12M') {
        openMovsDrawer(`Conciliació 12m: ${colLabel}`, conc.col12Ids[k] || [], retOpts);
      } else if (is12m) {
        const cell = conc.byYM[rk]?.[k];
        if (cell?.ids?.length) {
          openMovsDrawer(`Conciliació ${fmtYMHuman(rk)}: ${colLabel}`, cell.ids, retOpts);
        }
      } else {
        const cell = conc.byYear[Number(rk)]?.[k];
        if (cell?.ids?.length) {
          openMovsDrawer(`Conciliació ${rk}: ${colLabel}`, cell.ids, retOpts);
        }
      }
    });
  });
}
