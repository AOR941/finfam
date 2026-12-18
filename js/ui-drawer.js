/**
 * FINANCES FAMILIARS v0.2 — js/ui-drawer.js
 * Inspector progressiu de moviments (Resum + Moviments amb cerca, subfiltres i ordenació)
 * i panell de Control de Conciliació de Traspassos (ocultant files a 0,00 € per defecte).
 */

import { esc, fmtEur, calcConciliacio } from './engine.js';

let S = null;
let D = {
  mode: 'movs', // 'movs' | 'conc'
  title: '',
  baseList: [],
  view: 'movs', // 'resum' | 'movs'
  groupBy: 'grup', // 'grup' | 'cat' | 'compte' | 'coment'
  fGrup: '',
  fCat: '',
  fProc: '',
  fProj: '',
  fExc: '',
  q: '',
  sort: 'date_desc',
  limit: 60,
  showZeroConc: false
};

export function initDrawer(state) {
  S = state;
  const bg = document.getElementById('drawer-bg');
  const closeBtn = document.getElementById('btn-close-drawer');

  bg.addEventListener('click', (e) => {
    if (e.target === bg) closeDrawer();
  });
  closeBtn.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bg.classList.contains('open')) closeDrawer();
  });
}

export function closeDrawer() {
  document.getElementById('drawer-bg').classList.remove('open');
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
              <td>${esc(m.icona)} ${esc(m.cat)}</td>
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
              <span class="badge">${esc(m.icona)} ${esc(m.cat)}</span>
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

/* ======================== INSPECTOR DE MOVIMENTS ======================== */

export function openMovsDrawer(title, ids, opts = {}) {
  if (!S?.model) return;
  const idSet = new Set(ids || []);
  const baseList = S.model.movs.filter(m => idSet.has(m.id));

  D = {
    mode: 'movs',
    title,
    baseList,
    view: opts.defaultView || (baseList.length > 25 ? 'resum' : 'movs'),
    groupBy: opts.defaultGroupBy || 'grup',
    fGrup: '',
    fCat: '',
    fProc: '',
    fProj: '',
    fExc: '',
    q: '',
    sort: opts.defaultSort || 'date_desc',
    limit: 60,
    showZeroConc: false
  };

  document.getElementById('drawer-title').textContent = title;
  renderMovsDrawerBody();
  document.getElementById('drawer-bg').classList.add('open');
}

function getFilteredDrawerMovs() {
  const qNorm = D.q.trim().toLowerCase();
  const filtered = D.baseList.filter(m => {
    if (D.fGrup && m.grup !== D.fGrup) return false;
    if (D.fCat && m.cat !== D.fCat) return false;
    if (D.fProc && m.proc !== D.fProc) return false;
    if (D.fProj && (m.proj || '(Sense projecte)') !== D.fProj) return false;
    if (D.fExc && (m.exc || 'Operatiu') !== D.fExc) return false;
    if (qNorm) {
      const hay = `${m.concepte} ${m.coment} ${m.ent} ${m.cat} ${m.proj}`.toLowerCase();
      if (!hay.includes(qNorm)) return false;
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

function renderMovsDrawerBody() {
  const container = document.getElementById('drawer-body');
  const list = getFilteredDrawerMovs();
  const disc = S.discreet;

  let sumPos = 0, sumNeg = 0;
  list.forEach(m => {
    if (m.imp >= 0) sumPos += m.imp;
    else sumNeg += m.imp;
  });
  const net = sumPos + sumNeg;

  const hasActiveFilters = Boolean(D.fGrup || D.fCat || D.fProc || D.fProj || D.fExc || D.q.trim());

  // Capçalera estadística viva
  let html = `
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
        <div class="drw-stat-val">${list.length}${list.length !== D.baseList.length ? ` / ${D.baseList.length}` : ''}</div>
      </div>
    </div>

    <div class="drw-toolbar">
      <div class="seg-pills">
        <button type="button" class="seg-btn ${D.view === 'resum' ? 'active' : ''}" data-drw-view="resum">📊 Resum agrupat</button>
        <button type="button" class="seg-btn ${D.view === 'movs' ? 'active' : ''}" data-drw-view="movs">📋 Moviments (${list.length})</button>
      </div>
      ${hasActiveFilters ? `<button type="button" class="btn-soft" id="drw-clear-filters">✕ Neteja filtres</button>` : ''}
    </div>
  `;

  if (hasActiveFilters) {
    const chips = [];
    if (D.fGrup) chips.push(`<span class="pill">Grup: <b>${esc(D.fGrup)}</b></span>`);
    if (D.fCat) chips.push(`<span class="pill">Cat: <b>${esc(D.fCat)}</b></span>`);
    if (D.fProc) chips.push(`<span class="pill">Diari: <b>${esc(D.fProc)}</b></span>`);
    if (D.fProj) chips.push(`<span class="pill">Proj: <b>${esc(D.fProj)}</b></span>`);
    if (D.fExc) chips.push(`<span class="pill">Exc: <b>${esc(D.fExc)}</b></span>`);
    if (D.q) chips.push(`<span class="pill">Cerca: <b>${esc(D.q)}</b></span>`);
    html += `<div style="display:flex;flex-wrap:wrap;gap:5px;">${chips.join('')}</div>`;
  }

  if (D.view === 'resum') {
    html += renderDrawerSummaryView(list, disc);
  } else {
    html += renderDrawerMovementsView(list, disc);
  }

  container.innerHTML = html;
  bindDrawerEvents(container);
}

function renderDrawerSummaryView(list, disc) {
  const buckets = {};
  let totalAbs = 0;

  list.forEach(m => {
    let key = '';
    if (D.groupBy === 'grup') key = m.grup || 'Sense grup';
    else if (D.groupBy === 'cat') key = `${m.icona ? m.icona + ' ' : ''}${m.cat}`;
    else if (D.groupBy === 'compte') key = `${m.proc} · ${m.ent}`;
    else key = m.coment || m.proj || '(Sense comentari)';

    const rawVal = D.groupBy === 'cat' ? m.cat : (D.groupBy === 'compte' ? m.proc : key);
    if (!buckets[key]) buckets[key] = { key, filterVal: rawVal, count: 0, net: 0 };
    buckets[key].count++;
    buckets[key].net += m.imp;
  });

  const rows = Object.values(buckets).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  rows.forEach(r => { totalAbs += Math.abs(r.net); });
  const maxAbs = rows[0] ? Math.abs(rows[0].net) : 1;

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <span class="kpi-lbl">Toca qualsevol fila per filtrar-ne els moviments:</span>
      <select id="drw-groupby" class="sel-sm">
        <option value="grup" ${D.groupBy === 'grup' ? 'selected' : ''}>Agrupa per Grup</option>
        <option value="cat" ${D.groupBy === 'cat' ? 'selected' : ''}>Agrupa per Categoria</option>
        <option value="compte" ${D.groupBy === 'compte' ? 'selected' : ''}>Agrupa per Compte / Diari</option>
        <option value="coment" ${D.groupBy === 'coment' ? 'selected' : ''}>Agrupa per Comentari / Viatge</option>
      </select>
    </div>
    <div>
      ${rows.map((r, idx) => {
        const wPct = maxAbs > 0 ? Math.max(2, Math.round((Math.abs(r.net) / maxAbs) * 100)) : 0;
        const sharePct = totalAbs > 0 ? ((Math.abs(r.net) / totalAbs) * 100).toFixed(1).replace('.', ',') + '%' : '0%';
        return `
          <div class="sum-row" data-sum-idx="${idx}">
            <div class="sum-row-top">
              <span style="font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                ${esc(r.key)} <span style="font-weight:500;color:var(--muted);font-size:11.5px;">(${r.count} · ${sharePct})</span>
              </span>
              <span class="${r.net >= 0 ? 'pos' : 'neg'}" style="font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap;">
                ${fmtEur(r.net, 2, disc)}
              </span>
            </div>
            <div class="prog-wrap" style="height:6px;margin-top:5px;">
              <div class="prog-bar" style="width:${wPct}%;background:${r.net >= 0 ? 'var(--green)' : 'var(--accent)'}"></div>
            </div>
          </div>
        `;
      }).join('') || '<div class="kpi-lbl">Cap dada per agrupar.</div>'}
    </div>
  `;
}

function renderDrawerMovementsView(list, disc) {
  const procs = [...new Set(D.baseList.map(m => m.proc))].filter(Boolean).sort();
  const cats = [...new Set(D.baseList.map(m => m.cat))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ca'));
  const projs = [...new Set(D.baseList.map(m => m.proj || '(Sense projecte)'))].sort();
  const hasRealProj = D.baseList.some(m => Boolean(m.proj));
  const excs = [...new Set(D.baseList.map(m => m.exc || 'Operatiu'))].sort();

  const slice = list.slice(0, D.limit);
  const rem = list.length - slice.length;

  return `
    <div class="drw-filters">
      <input type="text" id="drw-q" value="${esc(D.q)}" placeholder="Cerca concepte, comentari...">
      ${cats.length > 1 ? `
        <select id="drw-cat">
          <option value="">Totes Categories (${cats.length})</option>
          ${cats.map(c => `<option value="${esc(c)}" ${D.fCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>` : ''}
      ${procs.length > 1 ? `
        <select id="drw-proc">
          <option value="">Tots els Diaris</option>
          ${procs.map(p => `<option value="${esc(p)}" ${D.fProc === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>` : ''}
      ${hasRealProj && projs.length > 1 ? `
        <select id="drw-proj">
          <option value="">Tots Projectes</option>
          ${projs.map(p => `<option value="${esc(p)}" ${D.fProj === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>` : ''}
      ${excs.length > 1 ? `
        <select id="drw-exc">
          <option value="">Totes Excepcions</option>
          ${excs.map(x => `<option value="${esc(x)}" ${D.fExc === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}
        </select>` : ''}
      <select id="drw-sort" title="Ordenació">
        <option value="date_desc" ${D.sort === 'date_desc' ? 'selected' : ''}>Data (més recent)</option>
        <option value="date_asc" ${D.sort === 'date_asc' ? 'selected' : ''}>Data (més antic)</option>
        <option value="imp_abs" ${D.sort === 'imp_abs' ? 'selected' : ''}>Import (més gran)</option>
        <option value="imp_asc" ${D.sort === 'imp_asc' ? 'selected' : ''}>Import (més petit)</option>
        <option value="cat_asc" ${D.sort === 'cat_asc' ? 'selected' : ''}>Categoria (A–Z)</option>
        <option value="conc_asc" ${D.sort === 'conc_asc' ? 'selected' : ''}>Concepte (A–Z)</option>
      </select>
    </div>

    ${renderMovementsBlock(slice, disc, D.sort, true)}

    ${rem > 0 ? `<button type="button" id="drw-more" class="btn-soft" style="width:100%;padding:9px;">Mostra'n 60 més (${rem} restants)</button>` : ''}
  `;
}

function bindDrawerEvents(container) {
  container.querySelectorAll('[data-drw-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      D.view = btn.dataset.drwView;
      renderMovsDrawerBody();
    });
  });

  const btnClear = container.querySelector('#drw-clear-filters');
  if (btnClear) {
    btnClear.addEventListener('click', () => {
      D.fGrup = ''; D.fCat = ''; D.fProc = ''; D.fProj = ''; D.fExc = ''; D.q = ''; D.limit = 60;
      renderMovsDrawerBody();
    });
  }

  const selGroup = container.querySelector('#drw-groupby');
  if (selGroup) {
    selGroup.addEventListener('change', (e) => {
      D.groupBy = e.target.value;
      renderMovsDrawerBody();
    });
  }

  // Clic en una fila de Resum -> aplica filtre i salta a Moviments
  const sumRows = container.querySelectorAll('[data-sum-idx]');
  if (sumRows.length) {
    const list = getFilteredDrawerMovs();
    const buckets = {};
    list.forEach(m => {
      let key = '';
      if (D.groupBy === 'grup') key = m.grup || 'Sense grup';
      else if (D.groupBy === 'cat') key = `${m.icona ? m.icona + ' ' : ''}${m.cat}`;
      else if (D.groupBy === 'compte') key = `${m.proc} · ${m.ent}`;
      else key = m.coment || m.proj || '(Sense comentari)';
      if (!buckets[key]) buckets[key] = { key, sample: m };
      buckets[key].net = (buckets[key].net || 0) + m.imp;
    });
    const ordered = Object.values(buckets).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

    sumRows.forEach(el => {
      el.addEventListener('click', () => {
        const item = ordered[Number(el.dataset.sumIdx)];
        if (!item) return;
        if (D.groupBy === 'grup') D.fGrup = item.sample.grup || 'Sense grup';
        else if (D.groupBy === 'cat') D.fCat = item.sample.cat;
        else if (D.groupBy === 'compte') { D.fProc = item.sample.proc; D.q = item.sample.ent; }
        else {
          if (item.sample.coment) D.q = item.sample.coment;
          else if (item.sample.proj) D.fProj = item.sample.proj;
        }
        D.limit = 60;
        D.view = 'movs';
        renderMovsDrawerBody();
      });
    });
  }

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
  bindSel('#drw-cat', 'fCat');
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

export function openConciliacioDrawer(showZero = false) {
  if (!S?.model) return;
  D.mode = 'conc';
  D.showZeroConc = showZero;
  document.getElementById('drawer-title').textContent = '⚖️ Control de Conciliació de Traspassos';
  renderConciliacioBody();
  document.getElementById('drawer-bg').classList.add('open');
}

function renderConciliacioBody() {
  const container = document.getElementById('drawer-body');
  const conc = calcConciliacio(S.model);
  const disc = S.discreet;
  const yearsToShow = D.showZeroConc ? conc.allYears : conc.nonZeroYears;

  let html = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
      <p style="font-size:12.5px;color:var(--muted);flex:1;min-width:200px;">
        Verifica que els traspassos cap al Comú, els traspassos entre bancs propis i les entitats amb Rol = Pont sumin exactament 0,00 €. S'oculten per defecte els anys quadrats.
      </p>
      <label class="chk-pill">
        <input type="checkbox" id="chk-conc-zeros" ${D.showZeroConc ? 'checked' : ''}>
        Mostrar anys a 0,00 € (${conc.allYears.length})
      </label>
    </div>
  `;

  if (!yearsToShow.length) {
    html += `
      <div class="banner-info" style="background:var(--green-soft);color:var(--green);border:1px solid var(--green-border);">
        ✓ Tots els traspassos i comptes pont de tots els anys (${conc.allYears.length} anys revisats) quadren a 0,00 €!
      </div>
    `;
  } else {
    html += `
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Any</th>
              ${conc.columns.map(c => `<th class="num">${esc(c.label)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${yearsToShow.map(y => `
              <tr>
                <td><b>${y}</b></td>
                ${conc.columns.map(c => {
                  const cell = conc.byYear[y]?.[c.key];
                  const val = cell?.sum || 0;
                  const isZero = Math.abs(val) < 0.02;
                  if (isZero && !D.showZeroConc) {
                    return `<td class="num" style="color:var(--muted);">—</td>`;
                  }
                  const hasMovs = cell?.ids?.length > 0;
                  return `<td class="num ${isZero ? 'pos' : 'neg'} ${hasMovs ? 'clickable' : ''}"
                    ${hasMovs ? `data-conc-y="${y}" data-conc-k="${esc(c.key)}" title="Toca per veure els ${cell.ids.length} moviments"` : ''}>
                    <b>${fmtEur(val, 2, disc)}</b>
                  </td>`;
                }).join('')}
              </tr>
            `).join('')}
            <tr style="background:var(--surface-2);font-weight:800;">
              <td>Total acumulat</td>
              ${conc.columns.map(c => {
                const tot = conc.colTotals[c.key] || 0;
                const ok = Math.abs(tot) < 0.05;
                const ids = conc.colIds[c.key] || [];
                return `<td class="num ${ok ? 'pos' : 'neg'} ${ids.length ? 'clickable' : ''}"
                  ${ids.length ? `data-conc-y="ALL" data-conc-k="${esc(c.key)}"` : ''}>
                  ${fmtEur(tot, 2, disc)}
                </td>`;
              }).join('')}
            </tr>
          </tbody>
        </table>
      </div>
      <div class="kpi-lbl">💡 Toca qualsevol import per obrir-ne els moviments implicats.</div>
    `;
  }

  container.innerHTML = html;

  const chk = container.querySelector('#chk-conc-zeros');
  if (chk) {
    chk.addEventListener('change', (e) => {
      D.showZeroConc = e.target.checked;
      renderConciliacioBody();
    });
  }

  container.querySelectorAll('[data-conc-k]').forEach(td => {
    td.addEventListener('click', () => {
      const y = td.dataset.concY;
      const k = td.dataset.concK;
      const colLabel = conc.columns.find(c => c.key === k)?.label || k;
      if (y === 'ALL') {
        openMovsDrawer(`Conciliació Total: ${colLabel}`, conc.colIds[k] || []);
      } else {
        const cell = conc.byYear[Number(y)]?.[k];
        if (cell?.ids?.length) {
          openMovsDrawer(`Conciliació ${y}: ${colLabel}`, cell.ids);
        }
      }
    });
  });
}
