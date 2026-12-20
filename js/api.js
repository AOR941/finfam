/**
 * FINANCES FAMILIARS v0.3 — js/api.js
 * Autenticació Google OAuth2 (GIS), lectura paral·lela via Google Sheets API v4 i memòria cau IndexedDB.
 * Cap credencial ni ID es desa al codi font: tot viu localment al navegador de l'usuari.
 */

const LS_PROFILES = 'ff_profiles_v02';
const LS_ACTIVE = 'ff_active_prof_v02';
const LS_TOKENS = 'ff_tokens_v02';
const DB_NAME = 'ff_cache_db_v02';
const DB_STORE = 'nucli_payloads';
const SCOPES = 'https://www.googleapis.com/auth/spreadsheets.readonly email';

export function extractSpreadsheetId(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return m ? m[1] : s.replace(/[^a-zA-Z0-9-_]/g, '');
}

/* ======================== GESTIÓ DE PERFILS LOCALS ======================== */

export function loadProfiles() {
  try {
    const arr = JSON.parse(localStorage.getItem(LS_PROFILES) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveProfile(prof) {
  const list = loadProfiles();
  const cleanId = prof.id || ('p_' + Date.now().toString(36));
  const entry = {
    id: cleanId,
    name: String(prof.name || 'Nucli').trim(),
    clientId: String(prof.clientId || '').trim(),
    spreadsheetId: extractSpreadsheetId(prof.spreadsheetId),
    email: String(prof.email || '').trim()
  };
  const idx = list.findIndex(p => p.id === cleanId || (p.spreadsheetId === entry.spreadsheetId && p.clientId === entry.clientId));
  if (idx >= 0) {
    entry.id = list[idx].id;
    entry.email = entry.email || list[idx].email || '';
    list[idx] = entry;
  } else {
    list.push(entry);
  }
  localStorage.setItem(LS_PROFILES, JSON.stringify(list));
  localStorage.setItem(LS_ACTIVE, entry.id);
  return entry;
}

export function deleteProfile(id) {
  const list = loadProfiles().filter(p => p.id !== id);
  localStorage.setItem(LS_PROFILES, JSON.stringify(list));
  if (localStorage.getItem(LS_ACTIVE) === id) {
    localStorage.setItem(LS_ACTIVE, list[0]?.id || '');
  }
}

export function getActiveProfile() {
  const list = loadProfiles();
  if (!list.length) return null;
  const activeId = localStorage.getItem(LS_ACTIVE);
  return list.find(p => p.id === activeId) || list[0];
}

export function setActiveProfileId(id) {
  localStorage.setItem(LS_ACTIVE, id);
}

/* ======================== ENLLAÇ RÀPID #setup PER AL MÒBIL ======================== */

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64 + pad);
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function buildSetupShareUrl(prof) {
  const payload = JSON.stringify({
    n: prof.name || 'Nucli',
    c: String(prof.clientId || '').trim(),
    s: extractSpreadsheetId(prof.spreadsheetId)
  });
  const base = window.location.origin + window.location.pathname;
  return `${base}#setup=${toBase64Url(payload)}`;
}

export function consumeSetupHash() {
  const h = window.location.hash || '';
  if (!h.startsWith('#setup=')) return null;
  try {
    const raw = fromBase64Url(h.slice(7));
    const obj = JSON.parse(raw);
    if (obj && obj.c && obj.s) {
      const saved = saveProfile({ name: obj.n || 'Nucli', clientId: obj.c, spreadsheetId: obj.s });
      history.replaceState(null, '', window.location.pathname + window.location.search);
      return saved;
    }
  } catch (e) {
    console.warn('No s\'ha pogut llegir el paràmetre #setup:', e);
  }
  history.replaceState(null, '', window.location.pathname + window.location.search);
  return null;
}

/* ======================== MEMÒRIA CAU INDEXEDDB ======================== */

function openCacheDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB no disponible'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: 'spreadsheetId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCachedData(spreadsheetId) {
  try {
    const db = await openCacheDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(spreadsheetId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveCachedData(spreadsheetId, rawPayload) {
  try {
    const db = await openCacheDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put({
        spreadsheetId,
        savedAt: Date.now(),
        rawPayload
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('No s\'ha pogut desar a IndexedDB:', e);
  }
}

/* ======================== TOKENS OAUTH2 (GOOGLE IDENTITY SERVICES) ======================== */

function readTokenMap() {
  try {
    return JSON.parse(localStorage.getItem(LS_TOKENS) || '{}') || {};
  } catch {
    return {};
  }
}

export function getValidCachedToken(profileId) {
  const map = readTokenMap();
  const entry = map[profileId];
  if (entry && entry.accessToken && entry.expiresAt > Date.now() + 30000) {
    return entry.accessToken;
  }
  return null;
}

export function clearCachedToken(profileId) {
  const map = readTokenMap();
  delete map[profileId];
  localStorage.setItem(LS_TOKENS, JSON.stringify(map));
}

function storeToken(profileId, accessToken, expiresInSec) {
  const map = readTokenMap();
  map[profileId] = {
    accessToken,
    expiresAt: Date.now() + Math.max(60, (Number(expiresInSec) || 3599) - 60) * 1000
  };
  localStorage.setItem(LS_TOKENS, JSON.stringify(map));
}

async function waitForGIS(timeoutMs = 7000) {
  const start = Date.now();
  while (!window.google?.accounts?.oauth2) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('No s\'ha pogut carregar el servei d\'autenticació de Google. Revisa la connexió a Internet.');
    }
    await new Promise(r => setTimeout(r, 80));
  }
}

export async function ensureAccessToken(profile, interactive = true) {
  const cached = getValidCachedToken(profile.id);
  if (cached) return cached;
  if (!interactive) return null;

  await waitForGIS();

  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: profile.clientId,
      scope: SCOPES,
      hint: profile.email || undefined,
      error_callback: (err) => {
        reject(new Error(err?.message || 'S\'ha cancel·lat o bloquejat la finestra d\'inici de sessió de Google.'));
      },
      callback: async (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Error d\'autorització OAuth2.'));
          return;
        }
        storeToken(profile.id, resp.access_token, resp.expires_in);
        // Desa l'email com a hint per facilitar futures renovacions en dispositius amb diversos comptes
        if (!profile.email) {
          try {
            const uRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${resp.access_token}` }
            });
            if (uRes.ok) {
              const uJson = await uRes.json();
              if (uJson.email) saveProfile({ ...profile, email: uJson.email });
            }
          } catch { /* opcional */ }
        }
        resolve(resp.access_token);
      }
    });

    client.requestAccessToken({ prompt: profile.email ? '' : 'select_account' });
  });
}

/* ======================== GOOGLE SHEETS API v4 (BATCH GET) ======================== */

function normSheet(s) {
  return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function quoteSheetRange(title) {
  return `'${String(title).replace(/'/g, "''")}'`;
}

export async function fetchNucliData(spreadsheetId, accessToken) {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;

  // 1. Metadades lleugeres (~1 KB) per descobrir pestanyes exactes i validar permisos
  const metaRes = await fetch(`${baseUrl}?fields=properties(title,timeZone),sheets.properties.title`, { headers });
  if (!metaRes.ok) {
    if (metaRes.status === 401) throw Object.assign(new Error('Sessió caducada. Torna a connectar.'), { status: 401 });
    if (metaRes.status === 403) throw new Error('Accés denegat (403): el teu compte de Google no té permís sobre aquest fitxer Nucli a Google Drive o la Google Sheets API no està activada al projecte Cloud.');
    if (metaRes.status === 404) throw new Error('No s\'ha trobat el fitxer Nucli (404). Revisa l\'ID o URL del Google Sheet.');
    throw new Error(`Error de Google Sheets API (${metaRes.status}).`);
  }
  const meta = await metaRes.json();
  const titles = (meta.sheets || []).map(s => s.properties?.title).filter(Boolean);
  const findTab = (candidates) => {
    for (const c of candidates) {
      const target = normSheet(c);
      const found = titles.find(t => normSheet(t) === target);
      if (found) return found;
    }
    return null;
  };

  const tabMap = {
    Config: findTab(['Config']),
    Diccionari: findTab(['Diccionari']),
    Entitats: findTab(['Entitats']),
    Projectes: findTab(['Projectes']),
    Pressupost: findTab(['Pressupost']),
    Moviments: findTab(['Vista Global', 'Global', 'Consolidat', 'Full 1'])
  };

  const requestedKeys = Object.entries(tabMap).filter(([, v]) => Boolean(v));
  const params = new URLSearchParams({
    valueRenderOption: 'UNFORMATTED_VALUE',
    dateTimeRenderOption: 'SERIAL_NUMBER'
  });
  requestedKeys.forEach(([, tabName]) => params.append('ranges', quoteSheetRange(tabName)));

  // 2. Descàrrega massiva en una sola petició HTTP comprimida
  const batchRes = await fetch(`${baseUrl}/values:batchGet?${params.toString()}`, { headers });
  if (!batchRes.ok) {
    throw new Error(`Error descarregant les taules del Nucli (${batchRes.status}).`);
  }
  const batchJson = await batchRes.json();
  const rangesOut = {};
  (batchJson.valueRanges || []).forEach((vr, idx) => {
    const key = requestedKeys[idx][0];
    rangesOut[key] = vr.values || [];
  });

  // 3. Si Config defineix PESTANYA_DADES personalitzada diferent de la descarregada, la llegim
  let movSheetName = tabMap.Moviments || '';
  const cfgRows = rangesOut.Config || [];
  let customDataTab = '';
  for (let i = 1; i < cfgRows.length; i++) {
    if (String(cfgRows[i]?.[0] || '').trim() === 'PESTANYA_DADES') {
      customDataTab = String(cfgRows[i]?.[1] || '').trim();
      break;
    }
  }
  if (customDataTab && normSheet(customDataTab) !== normSheet(movSheetName)) {
    const exactCustom = findTab([customDataTab]);
    if (exactCustom) {
      const customParams = new URLSearchParams({
        valueRenderOption: 'UNFORMATTED_VALUE',
        dateTimeRenderOption: 'SERIAL_NUMBER'
      });
      const cRes = await fetch(`${baseUrl}/values/${encodeURIComponent(quoteSheetRange(exactCustom))}?${customParams.toString()}`, { headers });
      if (cRes.ok) {
        const cJson = await cRes.json();
        rangesOut.Moviments = cJson.values || [];
        movSheetName = exactCustom;
      }
    }
  }

  if (!rangesOut.Moviments || !rangesOut.Moviments.length) {
    throw new Error('No s\'ha trobat la pestanya "Vista Global" (o està buida). Revisa el Nucli o defineix PESTANYA_DADES a Config.');
  }

  return {
    spreadsheetTitle: meta.properties?.title || 'Finances Familiars',
    timeZone: meta.properties?.timeZone || 'Europe/Madrid',
    movSheetName,
    syncedAt: Date.now(),
    ranges: rangesOut
  };
}
