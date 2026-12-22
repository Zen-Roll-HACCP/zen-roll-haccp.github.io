// Le contenu chiffré de l'autorisation reste dans l'onglet. IndexedDB ne conserve
// que la clé non exportable. Aucun jeton ni secret client dans localStorage.
const path = new URL('.', import.meta.url).pathname;
const prefix = 'zen-roll:auth:' + path + ':';
const accessKey = prefix + 'access';
const hintKey = prefix + 'hint';
const viewKey = prefix + 'section';
export const logoutKey = prefix + 'logout';
const month = 30 * 24 * 3600 * 1000;
const utf8 = new TextEncoder();

function read(place, name) {
  try { return globalThis[place].getItem(name); } catch { return null; }
}
function erase(place, name) {
  try { globalThis[place].removeItem(name); } catch { /* Stockage désactivé. */ }
}

async function deviceKey(create) {
  const db = await new Promise((resolve,reject) => {
    const req = indexedDB.open(prefix + 'protection', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  try {
    const candidate = create && await crypto.subtle.generateKey({name:'AES-GCM',length:256}, false, ['encrypt','decrypt']);
    // Une seule transaction évite que deux onglets créent deux clés différentes.
    return await new Promise((resolve,reject) => {
      const tx = db.transaction('keys', create ? 'readwrite' : 'readonly');
      const keys = tx.objectStore('keys');
      const req = keys.get('device');
      req.onsuccess = () => {
        if (!req.result && create) keys.put(candidate, 'device');
      };
      tx.oncomplete = () => resolve(req.result || candidate);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

function params(iv, name, clientId) {
  return {name:'AES-GCM', iv, additionalData:utf8.encode(JSON.stringify([name, clientId]))};
}

async function seal(key, name, clientId, payload) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(params(iv, name, clientId),key,utf8.encode(JSON.stringify(payload)));
  return JSON.stringify({iv:[...iv],data:[...new Uint8Array(data)]});
}

async function unseal(place, name, clientId) {
  const raw = read(place,name);
  if (!raw) return null;
  try {
    const {iv,data} = JSON.parse(raw);
    const key = await deviceKey(false);
    const bytes = await crypto.subtle.decrypt(params(new Uint8Array(iv),name,clientId),key,new Uint8Array(data));
    const value = JSON.parse(new TextDecoder().decode(bytes));
    if (Number.isFinite(value.deadline) && value.deadline > Date.now() && value.userId) return value;
  } catch { /* Données périmées, indisponibles ou associées à un autre client. */ }
  if (read(place,name) === raw) erase(place,name);
  return null;
}

export function forgetAccess() {
  erase('sessionStorage', accessKey);
}

export function forgetAccount(broadcast = false) {
  forgetAccess();
  erase('sessionStorage',hintKey);
  erase('sessionStorage',viewKey);
  erase('localStorage',hintKey);
  if (broadcast) {
    try { localStorage.setItem(logoutKey,crypto.randomUUID()); } catch { /* Onglet courant seulement. */ }
  }
}

export function savedAccess(clientId) {
  return unseal('sessionStorage',accessKey,clientId);
}

export async function savedAccount(clientId) {
  return await unseal('sessionStorage',hintKey,clientId) || await unseal('localStorage',hintKey,clientId);
}

export async function saveAccess(clientId, access, email, remember) {
  // Les deux enveloppes ont des usages distincts. L'adresse seule ne donne
  // aucun accès au registre. L’échéance du jeton provient de la réponse Google.
  const key = await deviceKey(true);
  const preference = {userId:access.userId, email:email || '', remember, deadline:Date.now()+month};
  const [packet,hint] = await Promise.all([
    seal(key,accessKey,clientId,access),
    seal(key,hintKey,clientId,preference)
  ]);
  if (access.deadline <= Date.now()) return false;
  sessionStorage.setItem(accessKey,packet);
  sessionStorage.setItem(hintKey,hint);
  if (remember) localStorage.setItem(hintKey,hint);
  else erase('localStorage',hintKey);
  return true;
}

export function rememberSection(value) {
  try { sessionStorage.setItem(viewKey,value); } catch { /* Facultatif. */ }
}
export function lastSection() {
  return read('sessionStorage',viewKey) === 'temperatures' ? 'temperatures' : 'photos';
}
