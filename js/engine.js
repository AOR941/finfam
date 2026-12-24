/**
 * FINANCES FAMILIARS v0.4 — js/engine.js
 * Motor financer pur (zero manipulació del DOM i zero regles ni noms "hardcoded").
 * Tot el comportament es governa des de les 5 taules del Nucli.
 */

export const MESOS = ['Gen', 'Feb', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Des'];
export const PALETTE = [
  '#0f766e', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#0891b2',
  '#16a34a', '#db2777', '#4f46e5', '#65a30d', '#ea580c', '#475569'
];

const SHEETS_EPOCH_UTC = Date.UTC(1899, 11, 30);

export function normKey(s) {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function entKey(proc, ent) {
  return `${normKey(proc)}||${normKey(ent)}`;
}

export function toBool(v) {
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  const s = normKey(v);
  return s === 'true' || s === 'si' || s === '1' || s === 'x' || s === 'veritat';
}

export function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v === null || v === undefined || v === '') return 0;
  const s = String(v).trim().replace(/[€\s]/g, '');
  if (!s) return 0;
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

export function toISODate(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') {
    if (v > 15000 && v < 120000) {
      const ms = SHEETS_EPOCH_UTC + Math.floor(v + 1e-9) * 86400000;
      return new Date(ms).toISOString().slice(0, 10);
    }
    return '';
  }
  const s = String(v).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = parseFloat(s);
    const ms = SHEETS_EPOCH_UTC + Math.floor(serial + 1e-9) * 86400000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  return '';
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

export function fmtEur(n, dec = 0, discreet = false) {
  if (discreet) return '•••• €';
  const val = Number.isFinite(n) ? n : 0;
  const clean = Math.abs(val) < (dec === 0 ? 0.5 : 0.005) ? 0 : val;
  return clean.toLocaleString('ca-ES', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec
  }) + ' €';
}

export function fmtPct(n) {
  if (!Number.isFinite(n)) return '—';
  return (n >= 0 ? '+' : '') + n.toFixed(1).replace('.', ',') + '%';
}

export function infoTip(text) {
  return `<button type="button" class="info-tip" data-tip="${esc(text)}" aria-label="Informació">ⓘ</button>`;
}

/* ======================== PARSERS DE LES 5 TAULES DEL NUCLI ======================== */

function parseConfig(rows) {
  const cfg = {};
  if (!Array.isArray(rows)) return cfg;
  for (let i = 1; i < rows.length; i++) {
    const k = String(rows[i]?.[0] ?? '').trim();
    if (k) cfg[k] = String(rows[i]?.[1] ?? '').trim();
  }
  return cfg;
}

function parseTableByHeaders(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map(normKey);
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || (!r[0] && !r[1])) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      const h = headers[c];
      if (!h) continue;
      const raw = r[c];
      if (h === 'activa' || h === 'actiu') {
        obj[h] = raw === undefined || raw === '' ? true : toBool(raw);
      } else if (h === 'pressupost' || h === 'any') {
        obj[h] = (raw === undefined || raw === null || raw === '') ? null : toNum(raw);
      } else {
        obj[h] = String(raw ?? '').trim();
      }
    }
    out.push(obj);
  }
  return out;
}

function parsePressupost(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map(normKey);
  const idx = (name) => headers.indexOf(normKey(name));

  const iAny = idx('any');
  const iGrup = idx('grup');
  const iEstr = idx('estructura');
  const iMod = idx('modalitat');
  const iBossa = idx('bossa anual');
  const mCols = ['gen', 'feb', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'des'].map(idx);

  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const yr = parseInt(row[iAny], 10);
    if (isNaN(yr) || yr < 2000 || yr > 2100) continue;
    const grup = String(row[iGrup] ?? '').trim();
    if (!grup) continue;
    const mod = String(row[iMod] ?? '').trim();
    const modNorm = normKey(mod);
    const months = mCols.map(c => (c >= 0 ? toNum(row[c]) : 0));
    const bossa = iBossa >= 0 ? toNum(row[iBossa]) : 0;
    const isBag = modNorm === 'bossa anual' || modNorm === 'bossa imprevistos';
    out.push({
      any: yr,
      grup,
      estructura: String(row[iEstr] ?? '').trim(),
      modalitat: mod,
      modNorm,
      bossa,
      mesos: months,
      total: isBag ? bossa : months.reduce((a, b) => a + b, 0)
    });
  }
  return out;
}

/* ======================== CONSTRUCCIÓ DEL MODEL EN MEMÒRIA ======================== */

export function buildModel(rawPayload) {
  const ranges = rawPayload.ranges || {};
  const today = todayISO();
  const config = parseConfig(ranges.Config);
  const diccionari = parseTableByHeaders(ranges.Diccionari);
  const entitats = parseTableByHeaders(ranges.Entitats);
  const projectes = parseTableByHeaders(ranges.Projectes);
  const pressupost = parsePressupost(ranges.Pressupost);

  const dictMap = {};
  const knownGrups = new Set();
  const tipusOrder = [];
  const seenTipus = new Set();
  const catIconMap = {};
  const grupIconVotes = {};
  const areaIconVotes = {};

  diccionari.forEach(d => {
    if (!d.categoria) return;
    dictMap[d.categoria] = d;
    if (d.grup) knownGrups.add(d.grup);
    if (d.tipus && !seenTipus.has(d.tipus)) {
      seenTipus.add(d.tipus);
      tipusOrder.push(d.tipus);
    }
    if (d.icona) {
      catIconMap[d.categoria] = d.icona;
      const weight = d.activa !== false ? 2 : 1;
      if (d.grup) {
        if (!grupIconVotes[d.grup]) grupIconVotes[d.grup] = {};
        grupIconVotes[d.grup][d.icona] = (grupIconVotes[d.grup][d.icona] || 0) + weight;
      }
      if (d.area) {
        if (!areaIconVotes[d.area]) areaIconVotes[d.area] = {};
        areaIconVotes[d.area][d.icona] = (areaIconVotes[d.area][d.icona] || 0) + weight;
      }
    }
  });

  const pickTopIcon = (votesMap) => {
    const out = {};
    Object.entries(votesMap).forEach(([k, counts]) => {
      let best = '';
      let bestScore = -1;
      Object.entries(counts).forEach(([ico, sc]) => {
        if (sc > bestScore) { bestScore = sc; best = ico; }
      });
      if (best) out[k] = best;
    });
    return out;
  };

  const grupIconMap = pickTopIcon(grupIconVotes);
  const areaIconMap = pickTopIcon(areaIconVotes);

  const entMap = {};
  const entCanonMap = {};
  const procCanonMap = {};
  const adhocEntCanon = {};
  const pontEntities = [];
  const procFromEnt = [];
  const seenProc = new Set();
  const activeDiarySet = new Set();

  entitats.forEach(e => {
    if (!e.procedencia || !e.entitat) return;
    const pNorm = normKey(e.procedencia);
    if (!procCanonMap[pNorm]) procCanonMap[pNorm] = e.procedencia;
    const canonP = procCanonMap[pNorm];
    e.procedencia = canonP;

    const exactKey = `${canonP}||${e.entitat}`;
    const normEKey = entKey(canonP, e.entitat);
    entMap[exactKey] = e;
    entMap[normEKey] = e;
    entCanonMap[normEKey] = e;

    if (normKey(e.rol) === 'pont') {
      pontEntities.push(e);
    } else if (e.activa !== false) {
      activeDiarySet.add(canonP);
    }
    if (!seenProc.has(canonP)) {
      seenProc.add(canonP);
      procFromEnt.push(canonP);
    }
  });

  const projMap = {};
  projectes.forEach(p => {
    if (p.projecte) projMap[p.projecte] = p;
  });

  const movRows = ranges.Moviments || [];
  const movHeaders = (movRows[0] || []).map(normKey);
  const findCol = (aliases) => {
    for (const a of aliases) {
      const pos = movHeaders.indexOf(normKey(a));
      if (pos >= 0) return pos;
    }
    return -1;
  };

  const cProc = findCol(['procedencia']);
  const cEnt  = findCol(['entitat']);
  const cDMov = findCol(['data moviment', 'datamoviment']);
  const cDVal = findCol(['data valor', 'datavalor']);
  const cConc = findCol(['concepte']);
  const cCred = findCol(['credit']);
  const cImp  = findCol(['import']);
  const cCat  = findCol(['categoria']);
  const cCom  = findCol(['comentaris', 'comentari']);
  const cProj = findCol(['projecte']);
  const cExc  = findCol(['excepcio']);

  const yearsSet = new Set();
  const movs = [];
  let nextId = 0;

  for (let i = 1; i < movRows.length; i++) {
    const r = movRows[i];
    if (!r) continue;
    const rawEnt = cEnt >= 0 ? String(r[cEnt] ?? '').trim() : '';
    const rawCat = cCat >= 0 ? String(r[cCat] ?? '').trim() : '';
    const dValRaw = cDVal >= 0 ? toISODate(r[cDVal]) : '';
    const dMovRaw = cDMov >= 0 ? toISODate(r[cDMov]) : '';
    if (!rawEnt && !rawCat && !dValRaw && !dMovRaw) continue;

    const dVal = dValRaw || dMovRaw;
    const dMov = dMovRaw || dValRaw;
    if (!dVal) continue;

    const yr = parseInt(dVal.slice(0, 4), 10);
    const mo = parseInt(dVal.slice(5, 7), 10);
    if (isNaN(yr) || isNaN(mo)) continue;
    yearsSet.add(yr);

    const rawProc = cProc >= 0 ? String(r[cProc] ?? '').trim() : '';
    const pNorm = normKey(rawProc);
    const proc = rawProc ? (procCanonMap[pNorm] || (procCanonMap[pNorm] = rawProc)) : '';
    if (proc && !seenProc.has(proc)) {
      seenProc.add(proc);
      procFromEnt.push(proc);
    }

    // Unifica el nom d'Entitat contra Entitats ignorant majúscules/minúscules i accents
    const eNormKey = entKey(proc, rawEnt);
    const matchedEnt = entCanonMap[eNormKey];
    const ent = matchedEnt
      ? matchedEnt.entitat
      : (rawEnt ? (adhocEntCanon[eNormKey] || (adhocEntCanon[eNormKey] = rawEnt)) : '');

    const isKnownCat = Boolean(rawCat && dictMap[rawCat]);
    const dOrig = dictMap[rawCat] || {};
    const vigName = dOrig['categoria vigencia'] || rawCat || 'Sense categoria';
    const dVig = dictMap[vigName] || dOrig;
    const tipus = dOrig.tipus || dVig.tipus || 'Despesa';
    if (tipus && !seenTipus.has(tipus)) {
      seenTipus.add(tipus);
      tipusOrder.push(tipus);
    }

    const rowExc = cExc >= 0 ? String(r[cExc] ?? '').trim() : '';
    const exc = rowExc || dOrig['excepcio per defecte'] || '';
    const rawContrapart = dOrig.contrapart || dVig.contrapart || '';
    const contrapart = rawContrapart ? (procCanonMap[normKey(rawContrapart)] || rawContrapart) : '';
    const imp = Math.round(toNum(cImp >= 0 ? r[cImp] : 0) * 100) / 100;
    const icona = dVig.icona || dOrig.icona || catIconMap[vigName] || '';

    movs.push({
      id: nextId++,
      proc,
      ent,
      dMov,
      dVal,
      any: yr,
      mes: mo,
      ym: dVal.slice(0, 7),
      concepte: cConc >= 0 ? String(r[cConc] ?? '').trim() : '',
      credit: cCred >= 0 ? toISODate(r[cCred]) : '',
      imp,
      catOrig: rawCat,
      cat: vigName,
      unknownCat: !isKnownCat,
      icona,
      grup: dVig.grup || 'Sense grup',
      area: dVig.area || 'Sense àrea',
      estr: dVig.estructura || '',
      nec: dVig.necessitat || '',
      tipus,
      contrapart,
      coment: cCom >= 0 ? String(r[cCom] ?? '').trim() : '',
      proj: cProj >= 0 ? String(r[cProj] ?? '').trim() : '',
      exc
    });
  }

  const hubProcs = new Set(pontEntities.map(e => e.procedencia));
  const procedencies = [
    ...procFromEnt.filter(p => hubProcs.has(p)),
    ...procFromEnt.filter(p => !hubProcs.has(p))
  ];

  const preferredTipus = ['Despesa', 'Ingrés', 'Inversió', 'Reemborsable'];
  const tipusList = [
    ...preferredTipus.filter(t => seenTipus.has(t)),
    ...tipusOrder.filter(t => !preferredTipus.includes(t))
  ];

  const years = Array.from(yearsSet).sort((a, b) => b - a);
  const explicitImpYears = new Set(
    pressupost.filter(r => r.modNorm === 'bossa imprevistos').map(r => r.any)
  );

  return {
    today,
    syncedAt: rawPayload.syncedAt || Date.now(),
    sheetName: rawPayload.movSheetName || 'Vista Global',
    spreadsheetTitle: rawPayload.spreadsheetTitle || 'Finances Familiars',
    config,
    diccionari,
    entitats,
    pontEntities,
    activeDiarySet,
    projectes,
    pressupost,
    dictMap,
    catIconMap,
    grupIconMap,
    areaIconMap,
    entMap,
    projMap,
    knownGrups,
    explicitImpYears,
    procedencies,
    tipusList,
    years,
    movs
  };
}

/* ======================== ICONOGRAFIA HOMOGÈNIA DINÀMICA ======================== */

export function getLevelIcon(model, level, key) {
  if (!model || !key) return '📌';
  if (level === 'cat') return model.catIconMap?.[key] || '🏷️';
  if (level === 'grup') return model.grupIconMap?.[key] || '📁';
  if (level === 'area') return model.areaIconMap?.[key] || '🗂️';
  if (level === 'proj') return model.projMap?.[key]?.icona || '🏷️';
  if (level === 'concepte') return '🏪';
  if (level === 'compte') return '🏦';
  if (level === 'any') return '📅';
  return '💬';
}

/* ======================== REGLES DE NEGOCI, FINESTRES I PRESSUPOST ======================== */

export function movsByProc(model, proc) {
  if (!model) return [];
  return proc === 'Tots' ? model.movs : model.movs.filter(m => m.proc === proc);
}

export function isAnnualBag(budRow) {
  return budRow.modNorm === 'bossa anual' || budRow.modNorm === 'bossa imprevistos';
}

export function isImprevistBag(budRow, model) {
  if (budRow.modNorm === 'bossa imprevistos') return true;
  if (budRow.modNorm === 'bossa anual' && !model.explicitImpYears.has(budRow.any)) {
    return !model.knownGrups.has(budRow.grup);
  }
  return false;
}

export function getBudgetForYear(model, yr) {
  const all = model?.pressupost || [];
  const exact = all.filter(b => b.any === yr);
  if (exact.length) return { rows: exact, refYear: yr, isFallback: false };
  const availYears = [...new Set(all.map(b => b.any))].sort((a, b) => b - a);
  if (!availYears.length) return { rows: [], refYear: yr, isFallback: false };
  let nearest = availYears[0];
  let bestDist = Math.abs(nearest - yr);
  for (const y of availYears) {
    const d = Math.abs(y - yr);
    if (d < bestDist) {
      nearest = y;
      bestDist = d;
    }
  }
  return { rows: all.filter(b => b.any === nearest), refYear: nearest, isFallback: true };
}

export function getClosedMonthsWindow(model, refYear, refMonth, count) {
  const today = model?.today || todayISO();
  const tYr = parseInt(today.slice(0, 4), 10);
  const tMo = parseInt(today.slice(5, 7), 10);

  let endYr = refYear;
  let endMo = refMonth;

  if (refYear > tYr || (refYear === tYr && refMonth >= tMo)) {
    endMo = tMo - 1;
    endYr = tYr;
    if (endMo <= 0) { endMo = 12; endYr--; }
    const candidateYM = `${endYr}-${String(endMo).padStart(2, '0')}`;
    if (model?.movs?.length && !model.movs.some(m => m.ym <= candidateYM)) {
      endYr = refYear;
      endMo = refMonth;
    }
  }

  const yms = [];
  let cy = endYr;
  let cm = endMo;
  for (let i = 0; i < count; i++) {
    yms.unshift(`${cy}-${String(cm).padStart(2, '0')}`);
    cm--;
    if (cm <= 0) { cm = 12; cy--; }
  }

  const firstYM = yms[0] || `${endYr}-${String(endMo).padStart(2, '0')}`;
  const sYr = parseInt(firstYM.slice(0, 4), 10);
  const sMo = parseInt(firstYM.slice(5, 7), 10);

  return {
    yms,
    ymSet: new Set(yms),
    endYear: endYr,
    endMonth: endMo,
    rangeLabel: `${MESOS[sMo - 1]} ${sYr} – ${MESOS[endMo - 1]} ${endYr}`
  };
}

/* ======================== CONCILIACIÓ DINÀMICA (ANUAL I MENSUAL 12M) ======================== */

export function calcConciliacio(model) {
  const movs = model.movs;

  const hubSet = new Set(model.pontEntities.map(e => e.procedencia));
  movs.forEach(m => {
    if (normKey(m.tipus) === 'traspas comu' && m.contrapart && m.contrapart !== m.proc) {
      if (normKey(m.area).includes('ingres')) hubSet.add(m.proc);
    }
  });
  const defaultHub = Array.from(hubSet)[0] || '';
  const hasAnyContrapart = movs.some(m => normKey(m.tipus) === 'traspas comu' && Boolean(m.contrapart));

  const colOrder = [];
  const colMeta = {};
  const ensureCol = (key, label) => {
    if (!colMeta[key]) {
      colMeta[key] = { key, label };
      colOrder.push(key);
    }
    return key;
  };

  const pontLookup = {};
  model.pontEntities.forEach(e => {
    const cKey = ensureCol(`pont:${e.procedencia}||${e.entitat}`, `Pont ${e.procedencia}·${e.entitat}`);
    pontLookup[entKey(e.procedencia, e.entitat)] = cKey;
  });

  const byYear = {};
  const byYM = {};
  const colTotals = {};
  const colIds = {};

  const addCell = (yr, ym, cKey, imp, movId) => {
    if (!byYear[yr]) byYear[yr] = {};
    if (!byYear[yr][cKey]) byYear[yr][cKey] = { sum: 0, ids: [] };
    byYear[yr][cKey].sum += imp;
    byYear[yr][cKey].ids.push(movId);

    if (ym) {
      if (!byYM[ym]) byYM[ym] = {};
      if (!byYM[ym][cKey]) byYM[ym][cKey] = { sum: 0, ids: [] };
      byYM[ym][cKey].sum += imp;
      byYM[ym][cKey].ids.push(movId);
    }

    colTotals[cKey] = (colTotals[cKey] || 0) + imp;
    if (!colIds[cKey]) colIds[cKey] = [];
    colIds[cKey].push(movId);
  };

  movs.forEach(m => {
    const tNorm = normKey(m.tipus);

    if (tNorm === 'traspas comu') {
      let cKey;
      if (hasAnyContrapart) {
        let other = '';
        let hub = defaultHub;
        if (m.contrapart && m.contrapart !== m.proc) {
          if (hubSet.has(m.proc)) {
            hub = m.proc;
            other = m.contrapart;
          } else if (hubSet.has(m.contrapart)) {
            hub = m.contrapart;
            other = m.proc;
          } else {
            const pair = [m.proc, m.contrapart].sort();
            other = pair[0];
            hub = pair[1];
          }
        } else if (defaultHub && m.proc !== defaultHub) {
          other = m.proc;
          hub = defaultHub;
        }
        if (other && hub) {
          cKey = ensureCol(`tc:${other}<->${hub}`, `${other} ↔ ${hub}`);
        } else {
          cKey = ensureCol('tc:global', 'Traspàs Comú');
        }
      } else {
        cKey = ensureCol('tc:global', 'Traspàs Comú');
      }
      addCell(m.any, m.ym, cKey, m.imp, m.id);
    } else if (tNorm === 'traspas propi') {
      const cKey = ensureCol('tp:global', 'Traspassos Banc');
      addCell(m.any, m.ym, cKey, m.imp, m.id);
    }

    const pKey = pontLookup[entKey(m.proc, m.ent)];
    if (pKey) {
      addCell(m.any, m.ym, pKey, m.imp, m.id);
    }
  });

  const rank = (k) => (k.startsWith('tc:') ? 1 : (k.startsWith('tp:') ? 2 : 3));
  const columns = colOrder
    .slice()
    .sort((a, b) => rank(a) - rank(b) || colMeta[a].label.localeCompare(colMeta[b].label))
    .map(k => colMeta[k]);

  const allYears = Object.keys(byYear).map(Number).sort((a, b) => b - a);
  const nonZeroYears = allYears.filter(y =>
    columns.some(c => Math.abs(byYear[y][c.key]?.sum || 0) >= 0.02)
  );

  const today = model.today || todayISO();
  let cy = parseInt(today.slice(0, 4), 10);
  let cm = parseInt(today.slice(5, 7), 10);
  const todayYM = `${cy}-${String(cm).padStart(2, '0')}`;

  const last12Set = new Set();
  for (let i = 0; i < 12; i++) {
    last12Set.add(`${cy}-${String(cm).padStart(2, '0')}`);
    cm--;
    if (cm <= 0) { cm = 12; cy--; }
  }
  Object.keys(byYM).forEach(ym => {
    if (ym > todayYM && columns.some(c => Math.abs(byYM[ym]?.[c.key]?.sum || 0) >= 0.02)) {
      last12Set.add(ym);
    }
  });

  const last12YMs = Array.from(last12Set).sort((a, b) => b.localeCompare(a));
  const nonZero12YMs = last12YMs.filter(ym =>
    columns.some(c => Math.abs(byYM[ym]?.[c.key]?.sum || 0) >= 0.02)
  );

  const col12Totals = {};
  const col12Ids = {};
  columns.forEach(c => {
    col12Totals[c.key] = 0;
    col12Ids[c.key] = [];
  });
  last12YMs.forEach(ym => {
    columns.forEach(c => {
      const cell = byYM[ym]?.[c.key];
      if (cell) {
        col12Totals[c.key] += cell.sum;
        col12Ids[c.key].push(...cell.ids);
      }
    });
  });

  let sumAbsGlobal = 0;
  let netSignedGlobal = 0;
  columns.forEach(c => {
    const v = colTotals[c.key] || 0;
    sumAbsGlobal += Math.abs(v);
    netSignedGlobal += v;
  });

  return {
    columns,
    byYear,
    byYM,
    allYears,
    nonZeroYears,
    last12YMs,
    nonZero12YMs,
    colTotals,
    colIds,
    col12Totals,
    col12Ids,
    sumAbsGlobal,
    netSignedGlobal,
    isOk: sumAbsGlobal < 0.05,
    hasAnnualDiff: nonZeroYears.length > 0
  };
}

/* ======================== ALARMES DEL SISTEMA VS. AVISOS DE PRESSUPOST ======================== */

export function calcHeaderStatus(model, selYear = null, selMonth = null) {
  const today = model.today;
  const todayMs = Date.parse(today + 'T00:00:00Z');
  const maxStaleDays = Math.max(1, parseInt(model.config?.DIES_ALARMA_DIARI || '15', 10) || 15);

  const byProc = {};
  model.procedencies.forEach(p => { byProc[p] = { proc: p, last: '', fut: 0, count: 0 }; });
  const unknownCatIds = [];

  model.movs.forEach(m => {
    if (m.unknownCat) unknownCatIds.push(m.id);
    if (!m.proc) return;
    if (!byProc[m.proc]) byProc[m.proc] = { proc: m.proc, last: '', fut: 0, count: 0 };
    byProc[m.proc].count++;
    if (m.dMov <= today) {
      if (m.dMov > byProc[m.proc].last) byProc[m.proc].last = m.dMov;
    } else {
      byProc[m.proc].fut++;
    }
  });

  const diaryStatuses = Object.values(byProc).filter(d => d.count > 0).map(d => {
    const daysAgo = d.last ? Math.max(0, Math.round((todayMs - Date.parse(d.last + 'T00:00:00Z')) / 86400000)) : 9999;
    return { ...d, daysAgo };
  });

  const conc = calcConciliacio(model);

  const alarms = [];
  if (!conc.isOk) {
    alarms.push({
      type: 'conc',
      severity: 'err',
      title: 'Desquadre de conciliació en traspassos o comptes pont',
      amount: conc.netSignedGlobal
    });
  }
  if (unknownCatIds.length > 0) {
    alarms.push({
      type: 'unknown_cat',
      severity: 'err',
      title: `${unknownCatIds.length} ${unknownCatIds.length === 1 ? 'moviment amb categoria buida o desconeguda' : 'moviments amb categoria buida o desconeguda'}`,
      ids: unknownCatIds
    });
  }

  const checkAllDiaries = model.activeDiarySet.size === 0;
  diaryStatuses.forEach(d => {
    if (!checkAllDiaries && !model.activeDiarySet.has(d.proc)) return;
    if (d.daysAgo > maxStaleDays) {
      alarms.push({
        type: 'stale_diary',
        severity: 'warn',
        proc: d.proc,
        daysAgo: d.daysAgo,
        last: d.last,
        title: `Diari «${d.proc}»: ${d.daysAgo} dies sense moviments nous`
      });
    }
  });

  const budgetAlerts = [];
  const yr = selYear || parseInt(today.slice(0, 4), 10);
  const mo = selMonth || parseInt(today.slice(5, 7), 10);
  const bud = getBudgetForYear(model, yr);

  if (bud.rows.length) {
    const varRows = bud.rows.filter(r => r.modNorm === 'variable mensual');
    const varKeys = new Set(varRows.map(r => `${r.grup}||${r.estructura}`));
    const budVarMonth = varRows.reduce((s, r) => s + (r.mesos[mo - 1] || 0), 0);

    let spentVarM = 0;
    const idsVarM = [];
    model.movs.forEach(m => {
      if (m.any === yr && m.mes === mo && normKey(m.tipus) === 'despesa' && m.exc === '' && varKeys.has(`${m.grup}||${m.estr}`)) {
        spentVarM += -m.imp;
        idsVarM.push(m.id);
      }
    });

    if (budVarMonth > 0 && spentVarM > budVarMonth + 0.5) {
      budgetAlerts.push({
        type: 'var_month',
        label: `Variable mensual (${MESOS[mo - 1]} ${yr})`,
        spent: spentVarM,
        limit: budVarMonth,
        excess: spentVarM - budVarMonth,
        ids: idsVarM
      });
    }

    bud.rows.filter(isAnnualBag).forEach(b => {
      const isImp = isImprevistBag(b, model);
      const bMovs = model.movs.filter(m =>
        m.any === yr && normKey(m.tipus) === 'despesa' &&
        (isImp ? m.exc === 'Imprevist' : (m.exc === '' && m.grup === b.grup && m.estr === b.estructura))
      );
      const spent = bMovs.reduce((s, m) => s - m.imp, 0);
      if (spent > b.total + 0.5) {
        budgetAlerts.push({
          type: 'bag',
          label: `Bossa ${b.grup} (${yr})`,
          spent,
          limit: b.total,
          excess: spent - b.total,
          ids: bMovs.map(x => x.id)
        });
      }
    });
  }

  return { diaryStatuses, conc, alarms, budgetAlerts, maxStaleDays };
}
