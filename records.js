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
export function equipmentList(rows) {
  const changes = new Map(), latest = new Map();
  for (const row of rows) {
    if (row.kind !== 'equipment' && row.kind !== 'temp') continue;
    const id = unitId(row);
    const map = row.kind === 'equipment' ? changes : latest;
    const prior = map.get(id);
    if (!prior || row.at > prior.at || (row.at === prior.at && row.id > prior.id)) map.set(id, row);
  }
  const ids = new Set([...changes.keys(), ...latest.keys()]);
  return [...ids].map(equipmentId => {
    const state = changes.get(equipmentId), reading = latest.get(equipmentId);
    return {
      equipmentId, name: (state || reading).name, active: state?.active ?? true,
      reading, updated: state?.at, pending: state?.pending || reading?.pending
    };
  }).sort((a,b) => Number(b.active) - Number(a.active) ||
    a.name.localeCompare(b.name, 'fr', {numeric: true}) || a.equipmentId.localeCompare(b.equipmentId));
}

// Les exemples sont figés à leur première ouverture et n’entrent jamais dans la file Google.
function examples() {
  const products = [
    ['Saumon frais', 'SA258'], ['Thon rouge', 'TR147'], ['Avocats', 'AV721'],
    ['Crevettes cuites', 'CR216'], ['Riz à sushi', 'RZ142'], ['Feuilles de nori', 'NO616'],
    ['Edamame', 'ED847'], ['Noix de Saint-Jacques', 'SJ713'], ['Gingembre mariné', 'GN231']
  ];
  const [hours, minutes] = time(Date.now()).split(':').map(Number);
  const nowMinutes = hours * 60 + minutes;
  const sampleTime = (offset, minuteOfDay) => {
    const clock = offset ? minuteOfDay : Math.min(Math.max(0, nowMinutes - 1), minuteOfDay);
    const noon = new Date(daysAgo(offset) + 'T12:00:00Z');
    const parisMinutes = Number(time(noon).slice(0, 2)) * 60;
    const instant = new Date(noon.getTime() + (clock - parisMinutes) * 60000);
    // Conserve la bonne heure locale en cas de changement d’heure.
    const delta = Number(time(instant).slice(0, 2)) * 60 + instant.getUTCMinutes() - clock;
    if (Math.abs(delta) === 60) instant.setTime(instant.getTime() - delta * 60000);
    return instant.toISOString();
  };
  return products.map(([name, lot], i) => {
    const target = [11*60+32, 10*60+45, 9*60+12, 8*60+34][i%4];
    const minute = i < 4 ? Math.max(0, Math.min(target, nowMinutes - 6 - i*21)) : target;
    return entry('photo', name, {
      lot, at: sampleTime(Math.floor(i/4), minute), sample: i
    });
  });
}

// Masquer uniquement le jeu complet de 12 exemples de la démo v1. Aucune
// suppression en base. Les relevés personnels et les files Drive restent intacts.
export function withoutOldSamples(rows) {
  const samples = [0,4,8].map(i => rows.find(r => r.kind === 'photo' && r.sample === i));
  if (samples.some(r => !r)) return rows;
  const legacy = rows.filter(r => r.kind === 'temp' && !r.equipmentId && r.note === '' && r.at.endsWith(':00.000Z'));
  if (legacy.length < 12) return rows;
  const hidden = new Set();
  for (const [j, values] of [[1.8,1.6,1.9,1.7], [2.6,2.8,2.5,2.6], [3.1,2.9,3.2,2.8]].entries()) {
    let name;
    for (const i of [1,2,3,0]) {
      const stamp = day(samples[Math.ceil(i/2)].at);
      const clock = (i%2 ? '18:' : '08:') + String(12-2*j).padStart(2,'0');
      const matches = legacy.filter(r => (!name || r.name === name) && r.value === values[i] &&
        day(r.at) === stamp && (i === 0 ? time(r.at) <= clock : time(r.at) === clock));
      if (matches.length !== 1) return rows;
      name = matches[0].name;
      hidden.add(matches[0].id);
    }
  }
  return rows.filter(r => !hidden.has(r.id));
}

// Une base de démonstration et une file locale distincte par identité Drive.
// Un enregistrement et sa photo sont toujours écrits ou retirés dans la même transaction.
export async function openRecords(account) {
  const database = await new Promise((resolve, reject) => {
    const name = 'zen-roll-v1:' + new URL('.', import.meta.url).pathname + ':' + account;
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const rows = request.result.createObjectStore('rows', {keyPath: 'id'});
      request.result.createObjectStore('pictures');
      if (account === 'demo') examples().forEach(row => rows.add(row));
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
    all: async () => {
      const rows = await run('readonly', store => store.getAll());
      return account === 'demo' ? withoutOldSamples(rows) : rows;
    },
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
