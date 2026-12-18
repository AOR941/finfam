/**
 * FINANCES FAMILIARS v0.2 — js/engine.js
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
  // Si porta coma decimal estil europeu (ex: 1.234,56 o -45,20)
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
  // Evita "-0 €"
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
    if (isNaN(yr) || yr < 2000 || yr > 2100) continue; // Ignora files de totals inferiors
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

  diccionari.forEach(d => {
    if (!d.categoria) return;
    dictMap[d.categoria] = d;
    if (d.grup) knownGrups.add(d.grup);
    if (d.tipus && !seenTipus.has(d.tipus)) {
      seenTipus.add(d.tipus);
      tipusOrder.push(d.tipus);
    }
  });

  const entMap = {};
  const pontEntities = [];
  const procFromEnt = [];
  const seenProc = new Set();

  entitats.forEach(e => {
    if (!e.procedencia || !e.entitat) return;
    const key = `${e.procedencia}||${e.entitat}`;
    entMap[key] = e;
    if (normKey(e.rol) === 'pont') {
      pontEntities.push(e);
    }
    if (!seenProc.has(e.procedencia)) {
      seenProc.add(e.procedencia);
      procFromEnt.push(e.procedencia);
    }
  });

  const projMap = {};
  projectes.forEach(p => {
    if (p.projecte) projMap[p.projecte] = p;
  });

  // Parseig i enriquiment dels moviments de Vista Global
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
    const ent = cEnt >= 0 ? String(r[cEnt] ?? '').trim() : '';
    const rawCat = cCat >= 0 ? String(r[cCat] ?? '').trim() : '';
    const dValRaw = cDVal >= 0 ? toISODate(r[cDVal]) : '';
    const dMovRaw = cDMov >= 0 ? toISODate(r[cDMov]) : '';
    if (!ent && !rawCat && !dValRaw && !dMovRaw) continue;

    const dVal = dValRaw || dMovRaw;
    const dMov = dMovRaw || dValRaw;
    if (!dVal) continue;

    const yr = parseInt(dVal.slice(0, 4), 10);
    const mo = parseInt(dVal.slice(5, 7), 10);
    if (isNaN(yr) || isNaN(mo)) continue;
    yearsSet.add(yr);

    const proc = cProc >= 0 ? String(r[cProc] ?? '').trim() : '';
    if (proc && !seenProc.has(proc)) {
      seenProc.add(proc);
      procFromEnt.push(proc);
    }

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
    const contrapart = dOrig.contrapart || dVig.contrapart || '';
    const imp = Math.round(toNum(cImp >= 0 ? r[cImp] : 0) * 100) / 100;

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
      icona: dVig.icona || dOrig.icona || '',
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

  // Ordena procedències posant primer els Diaris que tenen entitats Pont (ex: Comú) i després la resta
  const hubProcs = new Set(pontEntities.map(e => e.procedencia));
  const procedencies = [
    ...procFromEnt.filter(p => hubProcs.has(p)),
    ...procFromEnt.filter(p => !hubProcs.has(p))
  ];

  // Prioritza 'Despesa', 'Ingrés', 'Inversió', 'Reemborsable' al selector de Tipus
  const preferredTipus = ['Despesa', 'Ingrés', 'Inversió', 'Reemborsable'];
  const tipusList = [
    ...preferredTipus.filter(t => seenTipus.has(t)),
    ...tipusOrder.filter(t => !preferredTipus.includes(t))
  ];

  const years = Array.from(yearsSet).sort((a, b) => b - a);

  // Detecta per any si Pressupost ja usa la modalitat explícita 'Bossa imprevistos'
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
    projectes,
    pressupost,
    dictMap,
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

/* ======================== REGLES DE NEGOCI I PRESSUPOST ======================== */

export function movsByProc(model, proc) {
  if (!model) return [];
  return proc === 'Tots' ? model.movs : model.movs.filter(m => m.proc === proc);
}

export function isAnnualBag(budRow) {
  return budRow.modNorm === 'bossa anual' || budRow.modNorm === 'bossa imprevistos';
}

export function isImprevistBag(budRow, model) {
  if (budRow.modNorm === 'bossa imprevistos') return true;
  // Compatibilitat automàtica si encara no s'ha canviat la cel·la Modalitat a 'Bossa imprevistos':
  // una Bossa anual el Grup de la qual no existeix al Diccionari actua com a bossa d'imprevistos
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
  // Tria l'any pressupostat més proper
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

/* ======================== CONCILIACIÓ DINÀMICA (ZERO NOMS AL CODI) ======================== */

export function calcConciliacio(model) {
  const movs = model.movs;

  // 1. Descobreix si Diccionari té Contrapart configurada per desglossar parelles de Traspàs Comú
  const hubSet = new Set(model.pontEntities.map(e => e.procedencia));
  movs.forEach(m => {
    if (normKey(m.tipus) === 'traspas comu' && m.contrapart && m.contrapart !== m.proc) {
      // Si la categoria té Contrapart igual a un altre Diari i aquest Diari rep ingressos, és un hub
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

  // Pre-registra columnes de Ponts des d'Entitats (Rol = Pont)
  const pontLookup = {};
  model.pontEntities.forEach(e => {
    const cKey = ensureCol(`pont:${e.procedencia}||${e.entitat}`, `Pont ${e.procedencia}·${e.entitat}`);
    pontLookup[`${e.procedencia}||${e.entitat}`] = cKey;
  });

  const byYear = {};
  const colTotals = {};
  const colIds = {};

  const addCell = (yr, cKey, imp, movId) => {
    if (!byYear[yr]) byYear[yr] = {};
    if (!byYear[yr][cKey]) byYear[yr][cKey] = { sum: 0, ids: [] };
    byYear[yr][cKey].sum += imp;
    byYear[yr][cKey].ids.push(movId);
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
      addCell(m.any, cKey, m.imp, m.id);
    } else if (tNorm === 'traspas propi') {
      const cKey = ensureCol('tp:global', 'Traspassos Banc');
      addCell(m.any, cKey, m.imp, m.id);
    }

    const pKey = pontLookup[`${m.proc}||${m.ent}`];
    if (pKey) {
      addCell(m.any, pKey, m.imp, m.id);
    }
  });

  // Ordena les columnes: primer Traspàs Comú, després Traspassos Banc, després Ponts
  const rank = (k) => (k.startsWith('tc:') ? 1 : (k.startsWith('tp:') ? 2 : 3));
  const columns = colOrder
    .slice()
    .sort((a, b) => rank(a) - rank(b) || colMeta[a].label.localeCompare(colMeta[b].label))
    .map(k => colMeta[k]);

  const allYears = Object.keys(byYear).map(Number).sort((a, b) => b - a);
  const nonZeroYears = allYears.filter(y =>
    columns.some(c => Math.abs(byYear[y][c.key]?.sum || 0) >= 0.02)
  );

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
    allYears,
    nonZeroYears,
    colTotals,
    colIds,
    sumAbsGlobal,
    netSignedGlobal,
    isOk: sumAbsGlobal < 0.05,
    hasAnnualDiff: nonZeroYears.length > 0
  };
}

export function calcHeaderStatus(model) {
  const today = model.today;
  const byProc = {};
  model.procedencies.forEach(p => { byProc[p] = { proc: p, last: '', fut: 0, count: 0 }; });

  model.movs.forEach(m => {
    if (!m.proc) return;
    if (!byProc[m.proc]) byProc[m.proc] = { proc: m.proc, last: '', fut: 0, count: 0 };
    byProc[m.proc].count++;
    if (m.dMov <= today) {
      if (m.dMov > byProc[m.proc].last) byProc[m.proc].last = m.dMov;
    } else {
      byProc[m.proc].fut++;
    }
  });

  const diaryStatuses = Object.values(byProc).filter(d => d.count > 0);
  const conc = calcConciliacio(model);
  return { diaryStatuses, conc };
}
