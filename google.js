import { day, time, parseDegrees, unitId } from './records.js';

// OAuth pour navigateur. Le jeton d’accès reste uniquement en mémoire.
const fileScope = 'https://www.googleapis.com/auth/drive.file';
const drive = 'https://www.googleapis.com/drive/v3';
const upload = 'https://www.googleapis.com/upload/drive/v3';
const sheets = 'https://sheets.googleapis.com/v4/spreadsheets';
const folderMime = 'application/vnd.google-apps.folder';
const sheetMime = 'application/vnd.google-apps.spreadsheet';
const fileFields = 'id,parents,mimeType,trashed,shared,ownedByMe,appProperties';

export const validClientId = id => /^\d+[\w-]*\.apps\.googleusercontent\.com$/.test(id);

let identityScript;
export function loadIdentity() {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
  if (identityScript) return identityScript;
  identityScript = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    const timeout = setTimeout(fail, 15000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      identityScript = null;
      reject(new Error('Google est inaccessible. Vérifiez la connexion Internet puis réessayez.'));
    }
    script.onload = () => {
      clearTimeout(timeout);
      if (globalThis.google?.accounts?.oauth2) resolve();
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return identityScript;
}

export function authorize(clientId) {
  return new Promise((resolve, reject) => {
    const cancelled = () => reject(new Error('Connexion annulée ou fenêtre Google bloquée.'));
    const client = globalThis.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: fileScope,
      include_granted_scopes: false,
      error_callback: cancelled,
      callback(response) {
        if (response.error || !response.access_token) return cancelled();
        if (!response.scope?.split(' ').includes(fileScope)) {
          reject(new Error('L’accès aux fichiers du registre est nécessaire.'));
          return;
        }
        resolve(new GoogleRegister(response.access_token, Number(response.expires_in)));
      }
    });
    client.requestAccessToken({prompt: 'select_account'});
  });
}

class GoogleError extends Error {
  constructor(status, detail) {
    const reason = detail?.error?.errors?.[0]?.reason;
    let message = 'Google est indisponible. Réessayez dans quelques instants.';
    if (status === 401) message = 'Autorisation Google expirée. Reconnectez le même compte pour continuer.';
    if (status === 404) message = 'Fichier introuvable. Vérifiez le compte et la corbeille Drive.';
    if (status === 403) message = 'Accès refusé. Vérifiez les autorisations et l’activation des API Drive et Sheets.';
    if (status === 429 || /rateLimit/i.test(reason)) message = 'Quota de requêtes atteint. Réessayez dans une minute.';
    if (reason === 'storageQuotaExceeded') message = 'Espace Drive plein. Libérez de la place puis relancez la synchronisation.';
    super(message);
    this.status = status;
  }
}

const tables = {
  photo: {
    title: 'Produits',
    header: ['Identifiant', 'Horodatage UTC', 'Date (Paris)', 'Heure (Paris)', 'Produit', 'Lot', 'ID photo Drive', 'Lien privé'],
    fields: row => [row.lot, row.fileId, 'https://drive.google.com/open?id=' + row.fileId]
  },
  temp: {
    title: 'Températures',
    header: ['Identifiant', 'Horodatage UTC', 'Date (Paris)', 'Heure (Paris)', 'Réfrigérateur', 'Température (°C)', 'Observation', 'ID équipement'],
    fields: row => [row.value, row.note, unitId(row)]
  },
  equipment: {
    title: 'Équipements',
    header: ['Identifiant', 'Horodatage UTC', 'Date (Paris)', 'Heure (Paris)', 'Nom', 'ID équipement', 'État'],
    fields: row => [row.equipmentId, row.active ? 'Actif' : 'Archivé']
  }
};

function cells(values) {
  return {values: values.map(value => ({
    userEnteredValue: typeof value === 'number' ? {numberValue: value} : {stringValue: value}
  }))};
}

function decode(kind, row) {
  const [id, at, , , name, value, extra = ''] = row;
  if (typeof id !== 'string' || !id || !Number.isFinite(Date.parse(at)) || typeof name !== 'string' || !name.trim()) {
    throw new Error('Une ligne du registre est incomplète. Vérifiez le classeur Google Sheets.');
  }
  const base = {kind, id, at: new Date(at).toISOString(), name};
  if (kind === 'photo') {
    if (!/^[\w-]+$/.test(extra)) throw new Error('Une fiche ne contient pas d’identifiant photo valide.');
    return {...base, lot: String(value || ''), fileId: extra};
  }
  if (kind === 'equipment') {
    if (typeof value !== 'string' || !value || !['Actif', 'Archivé'].includes(extra)) {
      throw new Error('Une ligne de la liste des équipements est illisible. Vérifiez le classeur.');
    }
    return {...base, equipmentId: value, active: extra === 'Actif'};
  }
  const degrees = parseDegrees(value);
  if (degrees === null) throw new Error('Une température est illisible dans le registre.');
  return {...base, value: degrees, note: String(extra), equipmentId: String(row[7] || unitId(base))};
}

function validateFile(file, role) {
  if (file.trashed) throw new Error('Restaurez les éléments du registre depuis la corbeille Google Drive.');
  if (file.shared || !file.ownedByMe) throw new Error('Le registre est partagé ou a changé de propriétaire. Vérifiez l’accès privé dans Drive.');
  const mime = role === 'book' ? sheetMime : folderMime;
  if (file.mimeType !== mime || file.appProperties?.zenRoll !== role + '-v1') {
    throw new Error('Un fichier ne correspond plus au registre. Vérifiez le compte et le dossier dans Drive.');
  }
  return file;
}

function validateLocation(root, pictures, book) {
  const {zenBook, zenPhotos} = root.appProperties;
  if ((zenBook && zenBook !== book.id) || (zenPhotos && zenPhotos !== pictures.id)) {
    throw new Error('Le classeur ou le dossier photo a changé. Vérifiez le registre d’origine dans Drive.');
  }
  if (![pictures, book].every(file => file.parents?.includes(root.id))) {
    throw new Error('Remettez le classeur et le dossier des étiquettes dans leur dossier d’origine sur Drive.');
  }
}

export class GoogleRegister {
  #token;
  #deadline;
  #abort = new AbortController();
  constructor(token, duration) {
    this.#token = token;
    this.#deadline = Date.now() + (duration - 30) * 1000;
  }
  get expired() { return !this.#token || Date.now() >= this.#deadline }
  logout() {
    this.#token = '';
    this.#abort.abort();
  }
  async request(url, options = {}) {
    if (this.expired) throw new GoogleError(401);
    const headers = {Authorization: 'Bearer ' + this.#token};
    let body;
    if (options.json) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.json);
    }
    if (options.body) {
      headers['Content-Type'] = options.body.type;
      body = options.body;
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    this.#abort.signal.addEventListener('abort', abort);
    const timeout = setTimeout(abort, 40000);
    try {
      const response = await fetch(url, {
        method: options.method || (body ? 'POST' : 'GET'), headers, body,
        signal: controller.signal, cache: 'no-store', credentials: 'omit'
      });
      if (!response.ok) {
        if (response.status === 401) this.#token = '';
        throw new GoogleError(response.status, await response.json().catch(() => null));
      }
      return options.image ? await response.blob() : await response.json();
    } catch (error) {
      if (error instanceof GoogleError) throw error;
      throw new Error('Communication interrompue avec Google. Réessayez une fois en ligne.');
    } finally {
      clearTimeout(timeout);
      this.#abort.signal.removeEventListener('abort', abort);
    }
  }

  async identify() {
    const {user} = await this.request(drive + '/about?fields=user(permissionId,displayName,emailAddress)');
    if (!user?.permissionId) throw new Error('Compte Google non identifiable.');
    this.user = user;
    this.bindingKey = 'zen-roll:root:' + new URL('.', import.meta.url).pathname + ':' + user.permissionId;
    return user;
  }

  // Les marqueurs privés appartiennent au projet OAuth. Aucun nom de dossier
  // ou identifiant fourni par le navigateur ne suffit à autoriser l’accès.
  async find(role) {
    const query = new URLSearchParams({
      q: "'me' in owners and appProperties has { key='zenRoll' and value='" + role + "-v1' }",
      fields: 'files(' + fileFields + '),nextPageToken,incompleteSearch',
      spaces: 'drive', pageSize: '10'
    });
    const data = await this.request(drive + '/files?' + query);
    if (data.nextPageToken || data.incompleteSearch || data.files.length > 1) {
      throw new Error('Plusieurs registres possibles. Vérifiez le dossier Zen & Roll dans Drive.');
    }
    return data.files.length ? validateFile(data.files[0], role) : null;
  }

  async create(role, name, parent) {
    const file = await this.request(drive + '/files?fields=' + fileFields, {
      json: {
        name, mimeType: role === 'book' ? sheetMime : folderMime,
        appProperties: {zenRoll: role + '-v1', ...(role === 'root' ? {zenState:'creating'} : {})},
        ...(parent ? {parents: [parent]} : {})
      }
    });
    return validateFile(file, role);
  }

  async open(canCreate = false) {
    // Une confirmation est requise à la création. Un registre déjà initialisé
    // n’est jamais complété par un classeur neuf si une pièce a disparu.
    let [root, pictures, book] = await Promise.all(['root', 'photos', 'book'].map(role => this.find(role)));
    let knownRoot;
    try { if (this.bindingKey) knownRoot = localStorage.getItem(this.bindingKey); } catch { /* facultatif */ }
    if (knownRoot && knownRoot !== root?.id) {
      throw new Error('Le registre déjà utilisé sur cet appareil est introuvable. Vérifiez le compte, le projet Google et la corbeille Drive.');
    }
    const creating = root?.appProperties.zenState === 'creating';
    const incomplete = !root || !pictures || !book;
    if (incomplete && (root || pictures || book) && !creating) {
      throw new Error('Registre incomplet. Restaurez le dossier, le classeur ou les étiquettes dans Drive avant de continuer.');
    }
    this.resuming = creating;
    if (!canCreate && (incomplete || creating)) return false;
    const fresh = !root || creating;
    root ||= await this.create('root', 'Zen & Roll HACCP');
    pictures ||= await this.create('photos', 'Étiquettes produits', root.id);
    book ||= await this.create('book', 'Zen & Roll HACCP – Registre', root.id);
    validateLocation(root, pictures, book);
    this.folderId = root.id;
    this.photoFolder = pictures.id;
    this.bookId = book.id;
    this.bookUrl = sheets + '/' + encodeURIComponent(book.id);
    const ready = root.appProperties.zenState === 'ready-v2';
    await this.initializeBook(fresh, !ready && !fresh);
    if (!ready) {
      // La migration et la création sont rejouables après une coupure.
      const updated = await this.request(drive + '/files/' + encodeURIComponent(root.id) + '?fields=' + fileFields, {
        method: 'PATCH', json: {appProperties: {...root.appProperties,
          zenState: 'ready-v2', zenBook: book.id, zenPhotos: pictures.id}}
      });
      validateLocation(validateFile(updated, 'root'), pictures, book);
    }
    try { if (this.bindingKey) localStorage.setItem(this.bindingKey, root.id); } catch { /* facultatif */ }
    return true;
  }

  async verifyAccess() {
    // Vérifier aussi les droits d’une session restée ouverte sur le téléphone.
    const files = await Promise.all([['root',this.folderId], ['photos',this.photoFolder], ['book',this.bookId]]
      .map(async ([role,id]) => validateFile(await this.request(
        drive + '/files/' + encodeURIComponent(id) + '?fields=' + fileFields
      ), role)));
    validateLocation(...files);
  }

  async initializeBook(fresh, migrate) {
    const {sheets: tabs} = await this.request(this.bookUrl + '?fields=sheets(properties(sheetId,title))');
    const ids = {}, requests = [];
    const taken = new Set(tabs.map(tab => tab.properties.sheetId ?? 0));
    const props = (kind, sheetId) => ({sheetId, title: tables[kind].title, gridProperties: {frozenRowCount: 1}});
    function header(kind, offset = 0) {
      requests.push({updateCells: {
        start: {sheetId: ids[kind], rowIndex: 0, columnIndex: offset},
        rows: [cells(tables[kind].header.slice(offset))], fields: 'userEnteredValue'
      }});
    }
    function addTab(kind) {
      let id = 1;
      while (taken.has(id)) id++;
      taken.add(id);
      ids[kind] = id;
      requests.push({addSheet: {properties: props(kind, id)}});
      header(kind);
    }
    for (const [kind, {title}] of Object.entries(tables)) {
      const match = tabs.find(tab => tab.properties.title === title);
      if (match) ids[kind] = match.properties.sheetId ?? 0;
    }
    if (fresh && tabs.length === 1 && !Object.keys(ids).length) {
      const initial = await this.request(this.bookUrl + '/values/A:Z');
      if (initial.values?.length) throw new Error('Le classeur contient déjà des données. Initialisation interrompue.');
      ids.photo = tabs[0].properties.sheetId ?? 0;
      requests.push({updateSheetProperties: {
        properties: props('photo', ids.photo), fields: 'title,gridProperties.frozenRowCount'
      }});
      header('photo');
      addTab('temp');
      addTab('equipment');
    } else if (migrate && ids.photo != null && ids.temp != null && ids.equipment == null) {
      // Seul le schéma historique exact est autorisé. La colonne H doit
      // être entièrement libre et les anciennes valeurs restent en place.
      const params = new URLSearchParams({valueRenderOption: 'FORMULA'});
      params.append('ranges', "'Produits'!A1:H1");
      params.append('ranges', "'Températures'!A:H");
      const {valueRanges: [p,t]} = await this.request(this.bookUrl + '/values:batchGet?' + params);
      if (tables.photo.header.some((n,i) => n !== p.values?.[0]?.[i]) ||
          tables.temp.header.slice(0,7).some((n,i) => n !== t.values?.[0]?.[i]) ||
          t.values.some(row => row.length > 7)) {
        throw new Error('Structure du registre inconnue. Vérifiez les onglets et la colonne H des températures.');
      }
      header('temp', 7);
      addTab('equipment');
    } else if (Object.keys(tables).some(kind => ids[kind] == null)) {
      throw new Error('Onglet manquant. Restaurez les onglets Produits, Températures et Équipements dans le classeur.');
    }
    if (requests.length) await this.request(this.bookUrl + ':batchUpdate', {json: {requests}});
    this.ids = ids;
  }

  async list() {
    const params = new URLSearchParams({valueRenderOption: 'UNFORMATTED_VALUE'});
    for (const {title} of Object.values(tables)) params.append('ranges', "'" + title + "'!A:H");
    const {valueRanges} = await this.request(this.bookUrl + '/values:batchGet?' + params);
    const rows = new Map();
    for (const [i, kind] of Object.keys(tables).entries()) {
      const [header, ...records] = valueRanges[i].values || [];
      if (tables[kind].header.some((name, j) => name !== header?.[j])) {
        throw new Error('Colonnes du registre modifiées. Rétablissez les en-têtes dans Google Sheets.');
      }
      for (const record of records) {
        if (!record.length) continue;
        const row = decode(kind, record);
        if (rows.has(row.id)) throw new Error('Identifiant en double. Vérifiez le classeur Google Sheets.');
        rows.set(row.id, row);
      }
    }
    return rows;
  }

  async addRows(entries) {
    const requests = [];
    for (const [kind, table] of Object.entries(tables)) {
      const matching = entries.filter(row => row.kind === kind);
      if (!matching.length) continue;
      const rows = matching.map(row => cells([
        row.id, row.at, day(row.at), time(row.at), row.name, ...table.fields(row)
      ]));
      requests.push({appendCells: {sheetId: this.ids[kind], rows, fields: 'userEnteredValue'}});
    }
    if (requests.length) await this.request(this.bookUrl + ':batchUpdate', {json: {requests}});
  }

  async upload(row, db) {
    const jpeg = await db.photo(row.id);
    if (!jpeg) throw new Error('Photo locale introuvable. La fiche est en attente.');
    if (!row.fileId) {
      const {ids} = await this.request(drive + '/files/generateIds?count=1&space=drive');
      row.fileId = ids[0];
      // Réutiliser cet ID après une coupure empêche une deuxième copie dans Drive.
      await db.update(row);
    }
    const metadata = {
      id: row.fileId, name: day(row.at) + '_' + time(row.at).replace(':', '-') + '_' + row.id + '.jpg',
      mimeType: 'image/jpeg', parents: [this.photoFolder], appProperties: {zenRollEntry: row.id}
    };
    const boundary = 'zen' + row.id.replaceAll('-', '');
    const body = new Blob([
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify(metadata), '\r\n--' + boundary + '\r\nContent-Type: image/jpeg\r\n\r\n',
      jpeg, '\r\n--' + boundary + '--\r\n'
    ], {type: 'multipart/related; boundary=' + boundary});
    try {
      const result = await this.request(upload + '/files?uploadType=multipart&fields=id', {body});
      if (result.id !== row.fileId) throw new Error('Envoi de la photo non confirmé.');
    } catch (err) {
      if (err.status !== 409) throw err;
      const file = await this.request(drive + '/files/' + row.fileId + '?fields=appProperties,trashed,parents');
      if (file.trashed || file.appProperties?.zenRollEntry !== row.id || !file.parents?.includes(this.photoFolder)) {
        throw new Error('Vérifiez la photo concernée dans Google Drive.');
      }
    }
  }

  async image(id, entryId) {
    if (!/^[\w-]+$/.test(id)) throw new Error('Photo introuvable.');
    const file = await this.request(drive + '/files/' + id + '?fields=' + fileFields);
    if (file.trashed || file.shared || !file.ownedByMe || !file.parents?.includes(this.photoFolder) ||
        file.appProperties?.zenRollEntry !== entryId || file.mimeType !== 'image/jpeg') {
      throw new Error('Photo indisponible. Vérifiez son emplacement, la corbeille et les accès dans Drive.');
    }
    return this.request(drive + '/files/' + id + '?alt=media', {image: true});
  }

  async synchronize(db, onRead = () => {}) {
    await this.verifyAccess();
    const remote = await this.list();
    const pending = await db.all();
    try {
      // Une relance retrouve les lignes validées même si la réponse de Sheets a été perdue.
      const unsent = pending.filter(row => !remote.has(row.id));
      const changes = unsent.filter(row => row.kind === 'temp' || row.kind === 'equipment');
      if (changes.length) {
        await this.addRows(changes);
        for (const row of changes) remote.set(row.id, row);
      }
      for (const row of unsent.filter(item => item.kind === 'photo')) {
        await this.upload(row, db);
        await this.addRows([row]);
        remote.set(row.id, row);
      }
    } finally {
      // Un envoi en échec ne masque ni l’historique ni les autres fiches validées.
      onRead([...remote.values()]);
      const delivered = pending.filter(row => remote.has(row.id));
      if (delivered.length) await db.remove(delivered.map(row => row.id));
    }
    return [...remote.values()];
  }
}

export function withAccountLock(id, task) {
  return navigator.locks ? navigator.locks.request('zen-roll:' + id, task) : task();
}
