const zone = 'Europe/Paris';
const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone
});
const timeFormat = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone
});
const frenchDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: zone
});
export const day = (at = Date.now()) => dayFormat.format(new Date(at));
export const time = at => timeFormat.format(new Date(at));
export const dateText = stamp => frenchDate.format(new Date(stamp + 'T12:00:00Z'));

export function daysAgo(count) {
  const d = new Date(day() + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - count);
  return day(d);
}

export function dayName(stamp) {
  if (stamp === day()) return 'Aujourd’hui';
  if (stamp === daysAgo(1)) return 'Hier';
  return dateText(stamp);
}

export function celsius(value) {
  return value.toLocaleString('fr-FR', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + ' °C';
}

export function parseDegrees(input) {
  const s = String(input).trim().replace(',', '.').replace('−', '-');
  if (!/^[+-]?(?:\d{1,2}(?:\.\d)?|\.\d)$/.test(s)) return null;
  return Number(s);
}

export const normalize = s => s.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function entry(kind, name, extra = {}) {
  return { id: crypto.randomUUID(), kind, name: name.trim(), at: new Date().toISOString(), ...extra };
}

// Les anciens relevés n’avaient qu’un nom. Leur identifiant de repli est le
// même sur tous les appareils, y compris après un changement de libellé.
export const unitId = row => row.equipmentId || 'v1-' + normalize(row.name);

// Chaque correction a son propre identifiant. La date de mesure et l'identifiant
// de la fiche restent inchangés. Le journal décrit uniquement les champs métier.
export const actions = {edit: 'Modification', delete: 'Suppression', restore: 'Restauration'};
export function snapshot(row) {
  if (row.kind === 'photo') return {name: row.name, lot: row.lot || '', fileId: row.fileId || ''};
  return {name: row.name, value: row.value, note: row.note || '', equipmentId: unitId(row)};
}

export function revision(row, action, fields = {}, reason = '', replacement = false) {
  const before = snapshot(row);
  const patch = {};
  if (action === 'edit') {
    for (const [k,v] of Object.entries(fields)) {
      if (Object.hasOwn(before,k) && k !== 'fileId' && v !== before[k]) patch[k] = v;
    }
    if (patch.equipmentId) patch.name = fields.name;
    if (!replacement && !Object.keys(patch).length) return null;
  }
  const last = row.history?.[0]?.at;
  const at = new Date(Math.max(Date.now(), last ? Date.parse(last) + 1 : 0)).toISOString();
  return entry('revision', actions[action], {
    at, action, targetId: row.id, targetKind: row.kind, reason: reason.trim(),
    before, patch, replacement
  });
}

export function applyRevision(row, change) {
  if (!row || row.id !== change.targetId || row.kind !== change.targetKind) {
    throw new Error('La fiche à corriger est introuvable. Vérifiez le registre.');
  }
  const next = {...row, ...change.patch, revisionId: change.id};
  if (change.action !== 'edit') next.deleted = change.action === 'delete';
  if (change.replacement) {
    next.fileId = change.fileId || '';
    next.localImage = change.id;
  }
  if (change.pending) next.pending = true;
  return next;
}

// Dans Sheets les données corrigées et le journal ont été écrits ensemble.
// En local, rejouer seulement les corrections qui n'ont pas encore été appliquées.
export function currentRows(rows) {
  const entries = new Map(), changes = [];
  for (const row of rows) {
    if (row.kind === 'revision') changes.push(row);
    else entries.set(row.id, row.kind === 'photo' && row.pending ? {...row, localImage: row.id} : row);
  }
  changes.sort((a,b) => Number(!!b.committed) - Number(!!a.committed) ||
    (a.committed ? 0 : a.at.localeCompare(b.at) || a.id.localeCompare(b.id)));
  for (const change of changes) {
    const row = entries.get(change.targetId);
    if (!row || row.kind !== change.targetKind) continue;
    const next = change.committed ? {...row} : applyRevision(row, change);
    next.history = [change, ...(row.history || [])];
    entries.set(row.id, next);
  }
  return [...entries.values()];
}

export function equipmentList(rows) {
  const changes = new Map(), latest = new Map(), known = new Map();
  for (const row of rows) {
    if (row.kind !== 'equipment' && row.kind !== 'temp') continue;
    const id = unitId(row);
    known.set(id, row);
    if (row.deleted) continue;
    const map = row.kind === 'equipment' ? changes : latest;
    const prior = map.get(id);
    if (!prior || row.at > prior.at || (row.at === prior.at && row.id > prior.id)) map.set(id, row);
  }
  const ids = new Set(known.keys());
  return [...ids].map(equipmentId => {
    const state = changes.get(equipmentId), reading = latest.get(equipmentId);
    return {
      equipmentId, name: (state || reading || known.get(equipmentId)).name, active: state?.active ?? true,
      reading, updated: state?.at, pending: state?.pending || reading?.pending
    };
  }).sort((a,b) => Number(b.active) - Number(a.active) ||
    a.name.localeCompare(b.name, 'fr', {numeric: true}) || a.equipmentId.localeCompare(b.equipmentId));
}

// Une file locale distincte par identité Drive.
// Un enregistrement et sa photo sont toujours écrits ou retirés dans la même transaction.
export async function openRecords(account) {
  if (!account?.startsWith('drive-') || account.length <= 6) throw new Error('Compte Google requis.');
  const database = await new Promise((resolve, reject) => {
    const name = 'zen-roll-v1:' + new URL('.', import.meta.url).pathname + ':' + account;
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('rows', {keyPath: 'id'});
      request.result.createObjectStore('pictures');
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  function run(mode, operation) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(['rows', 'pictures'], mode);
      const request = operation(tx.objectStore('rows'), tx.objectStore('pictures'));
      tx.oncomplete = () => resolve(request?.result);
      tx.onabort = () => reject(tx.error || new Error('Écriture locale interrompue.'));
    });
  }
  return {
    all: () => run('readonly', store => store.getAll()),
    photo: id => run('readonly', (_, files) => files.get(id)),
    add: (entries, picture) => run('readwrite', (rows, files) => {
      entries.forEach(row => rows.add(row));
      if (picture) files.add(picture, entries[0].id);
    }),
    update: row => run('readwrite', rows => rows.put(row)),
    remove: ids => run('readwrite', (rows, files) => {
      for (const id of ids) {
        rows.delete(id);
        files.delete(id);
      }
    }),
    close: () => database.close()
  };
}

export async function preparePicture(file) {
  if (!file || file.size === 0) throw new Error('Cette photo est vide.');
  if (file.size > 40 * 1024 * 1024) throw new Error('Choisissez une photo de moins de 40 Mo.');
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d', {alpha: false});
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!jpeg) throw new Error('Encodage impossible');
    return jpeg;
  } catch {
    throw new Error('Photo illisible sur cet appareil. Essayez un fichier JPEG, PNG ou WebP.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
