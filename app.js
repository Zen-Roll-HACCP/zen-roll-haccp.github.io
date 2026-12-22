import { googleClientId } from './config.js';
import { authorize, loadIdentity, validClientId, withAccountLock } from './google.js';
import { openRecords, day, dayName, daysAgo, dateText, time, celsius, normalize, equipmentList, unitId } from './records.js';
import { icon } from './icons.js';
import { $, escapeText as esc, addPhoto, showPhoto, addTemperatures, manageEquipment, showDialog, lockDialog } from './dialogs.js';

const clientKey = 'zen-roll:oauth:' + new URL('.', import.meta.url).pathname;
const initialLimit = 24;
let clientId = googleClientId.trim();
let session;
let section = 'photos';
let view = 'grid';
let dates = null;
let limit = initialLimit;
let toastTimer;
let displayDate = day();

for (const el of document.querySelectorAll('i[data-icon]')) el.innerHTML = icon(el.dataset.icon);

function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => $('toast').hidden = true, 3500);
}

function showStatus() {
  const box = $('status');
  box.hidden = true;
  if (!session?.google) return;
  const {google, local, syncing, issue} = session;
  const count = local.length;
  const reconnect = google.expired;
  const offline = !navigator.onLine;
  if (!count && !syncing && !issue && !reconnect && !offline) return;
  const pending = count ? count + (count > 1 ? ' fiches en attente.' : ' fiche en attente.') : '';
  let message = '';
  if (offline) message = 'Hors ligne. Les saisies sont conservées sur cet appareil.';
  else if (reconnect) message = 'Autorisation expirée. Reconnectez le même compte.';
  else if (syncing) message = 'Synchronisation avec Google…';
  else if (issue) message = issue;
  box.className = offline || reconnect || issue ? 'issue' : '';
  box.innerHTML = icon(count ? 'pending' : 'cloud') + '<span>' + esc([message, pending].filter(Boolean).join(' ')) + '</span>';
  if (!offline && !syncing) {
    const button = document.createElement('button');
    button.textContent = reconnect ? 'Se reconnecter' : 'Réessayer';
    button.onclick = reconnect ? connectionDialog : () => sync(session);
    box.append(button);
  }
  box.hidden = false;
}

function allRows() {
  const rows = new Map(session.remote.map(row => [row.id, row]));
  for (const local of session.local) {
    if (!rows.has(local.id)) rows.set(local.id, {...local, pending: Boolean(session.google)});
  }
  return [...rows.values()].sort((a,b) => b.at.localeCompare(a.at) || ((a.sample ?? 0) - (b.sample ?? 0)));
}

const units = () => equipmentList(allRows());

const currentUrls = new Set();
const images = new Map();
let imageObserver;
function releaseImages() {
  imageObserver?.disconnect();
  for (const url of currentUrls) URL.revokeObjectURL(url);
  currentUrls.clear();
}

async function photoSource(row) {
  if (row.sample !== undefined && !session.google) return './media/label-' + row.sample + '.webp';
  const ws = session;
  if (!images.has(row.id)) {
    if (images.size >= 32) images.delete(images.keys().next().value);
    const loading = row.pending || !ws.google ? ws.db.photo(row.id) : ws.google.image(row.fileId, row.id);
    images.set(row.id, loading);
  }
  try {
    const file = await images.get(row.id);
    if (!file) throw new Error('Photo introuvable.');
    return file;
  } catch (error) {
    if (ws === session) images.delete(row.id);
    if (ws.google?.expired && ws === session) showStatus();
    throw error;
  }
}

function loadPictures(records) {
  const rows = new Map(records.map(row => [row.id, row]));
  const queue = [];
  let active = 0;
  async function load(img) {
    try {
      const file = await photoSource(rows.get(img.dataset.id));
      if (!img.isConnected) return;
      if (typeof file === 'string') img.src = file;
      else {
        const url = URL.createObjectURL(file);
        currentUrls.add(url);
        img.src = url;
      }
    } catch {
      if (img.isConnected) img.replaceWith('Photo indisponible');
    } finally {
      active--;
      runQueue();
    }
  }
  function runQueue() {
    while (active < 4 && queue.length) {
      const img = queue.shift();
      if (!img.isConnected) continue;
      active++;
      load(img);
    }
  }
  imageObserver = new IntersectionObserver((visible, observer) => {
    for (const item of visible) {
      if (item.isIntersecting) {
        observer.unobserve(item.target);
        queue.push(item.target);
      }
    }
    runQueue();
  }, {rootMargin: '200px'});
  document.querySelectorAll('.image img').forEach(img => imageObserver.observe(img));
}

function waitLabel(row) {
  return row.pending ? '<span class="pending">' + icon('pending', 15) + ' À synchroniser</span>' : '';
}

function photoCard(row) {
  return `<button type="button" class="card" data-open="${esc(row.id)}" aria-haspopup="dialog">
    <span class="image">
      <img data-id="${esc(row.id)}" alt="">
      <span class="stamp">${icon('clock', 14)}${time(row.at)}</span>
    </span>
    <span class="card-info">
      <span class="card-copy">
        <strong>${esc(row.name)}</strong>
        <small>${row.lot ? 'Lot ' + esc(row.lot) : 'Lot non renseigné'}</small>
        ${waitLabel(row)}
      </span>
      ${icon('expand', 18)}
    </span>
  </button>`;
}

function reading(row) {
  return `<div class="reading">
    <time>${icon('clock', 16)}${time(row.at)}</time>
    <strong>${esc(row.name)} ${waitLabel(row)}</strong>
    <span class="note">${esc(row.note)}</span>
    <b>${celsius(row.value)}</b>
  </div>`;
}

function renderLatest() {
  const equipment = units();
  const active = equipment.filter(row => row.active);
  const anyHistory = equipment.some(row => row.reading);
  const current = $('fridgeFilter').value;
  $('fridgeFilter').innerHTML = '<option value="">Tous les équipements</option>' +
    equipment.map(row => `<option value="${esc(row.equipmentId)}">${esc(row.name)}${row.active ? '' : ' (archivé)'}</option>`).join('');
  if (equipment.some(item => item.equipmentId === current)) $('fridgeFilter').value = current;
  const waiting = session.google && !session.loaded;
  $('equipmentHead').hidden = $('add').hidden = $('latest').hidden = !active.length || !!waiting;
  $('noEquipment').hidden = !!active.length || !!waiting;
  $('emptyTitle').textContent = equipment.length ? 'Aucun équipement actif' : 'Aucun équipement';
  $('emptyHint').textContent = equipment.length
    ? 'Réactivez un appareil ou ajoutez-en un nouveau. Vos anciens relevés restent disponibles.'
    : 'Créez la liste de vos appareils pour commencer les relevés de température.';
  $('firstLabel').textContent = equipment.length ? 'Gérer les équipements' : 'Ajouter un équipement';
  $('toolbar').hidden = $('historyTitle').hidden = !anyHistory;
  $('latest').innerHTML = active.map(item => `
    <button class="latest" data-fridge="${esc(item.equipmentId)}" title="${anyHistory ? 'Voir l’historique de cet équipement' : 'Relever les températures'}">
      <strong>${icon('fridge', 20)} ${esc(item.name)}</strong>
      <span class="number">${item.reading ? celsius(item.reading.value) : '—'}</span>
      <span class="muted">${item.reading ? dayName(day(item.reading.at)) + ' · ' + time(item.reading.at) : 'Aucun relevé'}</span>
      ${waitLabel(item)}
      ${icon('next', 17)}
    </button>`).join('');
}

function renderEntries() {
  if (!session) return;
  releaseImages();
  const photos = section === 'photos';
  const query = normalize($('query').value);
  const fridge = $('fridgeFilter').value;
  const rows = allRows().filter(row => {
    if (row.kind !== (photos ? 'photo' : 'temp')) return false;
    if (dates && (day(row.at) < dates.start || day(row.at) > dates.end)) return false;
    if (photos) return normalize(row.name + ' ' + row.lot).includes(query);
    return !fridge || unitId(row) === fridge;
  });
  const grouped = new Map();
  const page = rows.slice(0, limit);
  for (const row of page) {
    const stamp = day(row.at);
    if (!grouped.has(stamp)) grouped.set(stamp, []);
    grouped.get(stamp).push(row);
  }
  $('more').hidden = limit >= rows.length;
  if (session.google && !session.loaded) {
    $('entries').innerHTML = session.syncing ? '<div class="empty" role="status">Ouverture du registre…</div>' : '';
    return;
  }
  if (!photos && $('historyTitle').hidden) {
    $('entries').replaceChildren();
    return;
  }
  if (!rows.length) {
    const filtered = dates || (photos ? query : fridge);
    let title = photos ? 'Aucune photo' : 'Aucun relevé';
    if (filtered) title = 'Aucun résultat';
    const action = photos ? 'Ajouter une photo' : 'Saisir une température';
    const content = session.syncing && !session.remote.length ? 'Chargement du registre…' : title;
    $('entries').innerHTML = `<div class="empty">
      ${icon(photos ? 'photos' : 'thermo', 40)}<h2>${content}</h2>
      <button id="emptyAction" class="secondary">${filtered ? 'Effacer les filtres' : action}</button>
    </div>`;
    $('emptyAction').onclick = filtered ? resetFilters : createEntry;
    return;
  }
  $('entries').innerHTML = [...grouped].map(([stamp, entries]) => {
    const fullDate = dateText(stamp);
    const title = dayName(stamp);
    return `<section class="group">
      <div class="day">
        <h2>${title}</h2>${title !== fullDate ? '<time datetime="' + stamp + '">' + fullDate + '</time>' : ''}
      </div>
      <div class="${photos ? 'gallery ' + view : 'readings'}">
        ${entries.map(photos ? photoCard : reading).join('')}
      </div>
    </section>`;
  }).join('');
  if (photos) loadPictures(page);
}

function render() {
  if (!session) return;
  const live = Boolean(session.google);
  const photos = section === 'photos';
  const title = photos ? 'Traçabilité photo' : 'Températures';
  $('modules').hidden = false;
  $('register').hidden = false;
  $('loggedOut').hidden = $('loading').hidden = true;
  $('account').classList.toggle('connected', live);
  $('accountName').textContent = live ? (session.google.user.displayName || 'Mon compte') : 'Mode démo';
  $('avatar').innerHTML = icon(live ? 'cloud' : 'user');
  document.title = 'Zen & Roll HACCP · ' + title;
  $('pageTitle').textContent = title;
  $('add').innerHTML = photos
    ? icon('camera', 21) + '<span>Ajouter<span class="short-hide"> une photo</span></span>'
    : icon('plus', 21) + '<span>Relever<span class="short-hide"> les températures</span></span>';
  $('add').setAttribute('aria-label', photos ? 'Ajouter une photo' : 'Relever les températures');
  for (const tab of document.querySelectorAll('[data-section]')) {
    if (tab.dataset.section === section) tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  }
  $('views').hidden = $('searchBox').hidden = !photos;
  $('fridgeBox').hidden = $('latest').hidden = $('historyTitle').hidden = photos;
  $('equipmentHead').hidden = $('noEquipment').hidden = true;
  $('toolbar').hidden = false;
  $('add').hidden = live && !session.loaded;
  if (!photos) renderLatest();
  showStatus();
  renderEntries();
}

function setDate(start, end, label) {
  dates = start ? {start, end} : null;
  $('dateLabel').textContent = label;
  $('dateFilter').setAttribute('aria-label', label);
  $('dateFilter').classList.toggle('active', !!dates);
  $('datePane').hidden = true;
  $('dateFilter').setAttribute('aria-expanded', 'false');
  limit = initialLimit;
}

function resetFilters() {
  $('query').value = $('fridgeFilter').value = '';
  setDate(null, null, 'Toutes les dates');
  render();
}

function toggleDates(visible) {
  $('datePane').hidden = !visible;
  $('dateFilter').setAttribute('aria-expanded', String(visible));
  if (visible) {
    $('dateFrom').value = dates?.start || day();
    $('dateTo').value = dates?.end || day();
    $('dateTo').min = $('dateFrom').value;
  }
}

$('dateFilter').onclick = () => toggleDates($('datePane').hidden);
$('dateFrom').onchange = () => {
  $('dateTo').min = $('dateFrom').value;
  if ($('dateTo').value < $('dateFrom').value) $('dateTo').value = $('dateFrom').value;
};
$('datePane').onsubmit = event => {
  event.preventDefault();
  const start = $('dateFrom').value;
  const end = $('dateTo').value;
  const short = stamp => stamp.split('-').reverse().join('/');
  setDate(start, end, start === end ? short(start) : short(start) + ' – ' + short(end));
  renderEntries();
};
for (const button of document.querySelectorAll('[data-days]')) {
  button.onclick = () => {
    const range = {
      all: [null, null], today: [day(), day()], yesterday: [daysAgo(1), daysAgo(1)], week: [daysAgo(6), day()]
    }[button.dataset.days];
    setDate(...range, button.textContent);
    renderEntries();
  };
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('datePane').hidden) {
    toggleDates(false);
    $('dateFilter').focus();
  }
});
document.addEventListener('click', event => {
  if (!event.target.closest('.date-wrap')) toggleDates(false);
});
$('query').oninput = $('fridgeFilter').onchange = () => {
  limit = initialLimit;
  renderEntries();
};
$('latest').onclick = event => {
  const btn = event.target.closest('[data-fridge]');
  if (!btn) return;
  if ($('historyTitle').hidden) return createEntry();
  $('fridgeFilter').value = btn.dataset.fridge;
  setDate(null, null, 'Toutes les dates');
  renderEntries();
  $('historyTitle').scrollIntoView({block: 'start', behavior: 'smooth'});
};
for (const option of document.querySelectorAll('[data-view]')) {
  option.onclick = () => {
    view = option.dataset.view;
    for (const button of document.querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    }
    renderEntries();
  };
}
$('modules').onclick = event => {
  const target = event.target.closest('[data-section]')?.dataset.section;
  if (!target || target === section) return;
  section = target;
  resetFilters();
};
$('entries').onclick = event => {
  const open = event.target.closest('[data-open]');
  if (!open) return;
  const row = allRows().find(item => item.id === open.dataset.open);
  if (row) showPhoto(row, photoSource);
};
$('more').onclick = () => { limit += initialLimit; renderEntries() };

function manage() {
  manageEquipment(units(), save);
}
$('firstUnit').onclick = $('manage').onclick = manage;
function createEntry() {
  if (section === 'photos') return addPhoto(save);
  const active = units().filter(item => item.active);
  if (!active.length) return manage();
  addTemperatures(active, save);
}
$('add').onclick = createEntry;

async function sync(ws, inform = false) {
  if (!ws?.google || ws !== session || ws.google.expired || !navigator.onLine) return showStatus();
  if (ws.syncing) {
    ws.repeat = true;
    return;
  }
  ws.syncing = true;
  ws.issue = '';
  showStatus();
  try {
    await withAccountLock(ws.key, () => ws.google.synchronize(ws.db, rows => {
      ws.remote = rows;
      ws.loaded = true;
    }));
    if (session !== ws) return;
    ws.last = new Date();
    if (inform && session === ws) toast('Registre synchronisé avec Google');
  } catch (error) {
    ws.issue = error.message;
  } finally {
    if (ws === session) {
      try {
        ws.local = await ws.db.all();
      } catch {
        ws.issue = 'Stockage local inaccessible. Rouvrez ce navigateur.';
      }
    }
    ws.syncing = false;
    if (ws === session) {
      render();
      if (ws.repeat) {
        ws.repeat = false;
        if (!ws.issue) void sync(ws);
      }
    }
  }
}

async function save(entries, picture) {
  const ws = session;
  await ws.db.add(entries, picture);
  ws.local = await ws.db.all();
  if (ws !== session) return;
  resetFilters();
  if (ws.google) {
    toast('Enregistré sur cet appareil · En attente de Google');
    void sync(ws, true);
  } else {
    toast('Enregistré sur cet appareil · Mode démo');
  }
}

function disconnect() {
  const previous = session;
  session = null;
  previous?.google?.logout();
  previous?.db.close();
  releaseImages();
  images.clear();
  $('modal').close();
  $('entries').replaceChildren();
  $('latest').replaceChildren();
  $('query').value = '';
  $('fridgeFilter').replaceChildren();
  $('status').hidden = $('modules').hidden = $('register').hidden = true;
  $('account').classList.remove('connected');
  $('avatar').innerHTML = icon('user');
  $('accountName').textContent = 'Connexion';
  $('loading').hidden = true;
  $('loggedOut').hidden = false;
  document.title = 'Zen & Roll HACCP · Connexion';
  $('loggedOut').innerHTML = `
    <img src="./media/zen.svg" width="70" height="70" alt="">
    <h1>Zen &amp; Roll HACCP</h1>
    <p>Accédez à vos photos et à vos relevés de température avec le compte Google du restaurant.</p>
    <button id="startGoogle" class="google-btn">${icon('cloud')} Connexion Google</button>
    <button id="startDemo" class="link">Ouvrir la démo locale</button>`;
  $('startGoogle').onclick = connectionDialog;
  $('startDemo').onclick = () => enter().catch(storageFailure);
}

async function enter(google = null) {
  const key = google ? 'drive-' + google.user.permissionId : 'demo';
  const db = await openRecords(key);
  const local = await db.all();
  disconnect();
  session = {db, google, local, loaded: !google, remote: [], key, syncing: false, repeat: false, issue: ''};
  section = 'photos';
  resetFilters();
  if (google) void sync(session);
}

function storageFailure() {
  disconnect();
  $('status').className = 'issue';
  $('status').textContent = 'Impossible d’ouvrir le stockage local. Autorisez les données du site dans ce navigateur puis réessayez.';
  $('status').hidden = false;
}

function accountDialog() {
  if (!session) return connectionDialog();
  const {google, local, last} = session;
  const description = google
    ? 'Registre privé dans Google Drive. ' + (last ? 'Dernière synchronisation à ' + time(last) + '.' : 'Synchronisation à terminer.')
    : 'Les photos, les équipements et les relevés de la démo restent dans ce navigateur. Ils sont séparés du registre Google.';
  showDialog('Compte et données', `
    <div class="dialog-body">
      <div class="account-info">
        <strong>${google ? esc(google.user.emailAddress || google.user.displayName) : 'Démonstration locale'}</strong>
        <p>${description}</p>
      </div>
      ${google && local.length ? '<p class="warning">En attente sur cet appareil : ' + local.length + '. Rouvrez ce compte pour terminer l’envoi.</p>' : ''}
      <div class="account-actions">
        ${!google || google.expired ? `<button class="google-btn" id="connect">${icon('cloud')}${google ? 'Se reconnecter à Google' : 'Connecter Google Drive'}</button>`
        : `<button class="secondary" id="refresh">${icon('refresh')}Synchroniser maintenant</button>
          <a target="_blank" rel="noopener noreferrer" class="link" href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(google.bookId)}/edit">Ouvrir le classeur Google Sheets</a>
          <a target="_blank" rel="noopener noreferrer" class="link" href="https://drive.google.com/drive/folders/${encodeURIComponent(google.photoFolder)}">Ouvrir les photos dans Drive</a>`}
        ${google ? '<button id="signOut" class="secondary">Se déconnecter</button>' : ''}
        ${!google && !googleClientId && clientId ? '<button id="changeId" class="link">Modifier la configuration Google</button>' : ''}
      </div>
    </div>`);
  if ($('connect')) $('connect').onclick = connectionDialog;
  if ($('changeId')) $('changeId').onclick = setupDialog;
  if ($('refresh')) $('refresh').onclick = () => {
    $('modal').close();
    void sync(session, true);
  };
  if ($('signOut')) $('signOut').onclick = disconnect;
}
$('account').onclick = accountDialog;

function setupDialog() {
  showDialog('Configurer Google', `
    <form class="dialog-body" id="settings">
      <p>Pour relier cette version à Drive, configurez l’accès Google du restaurant une seule fois.</p>
      <ol class="setup fine">
        <li>Dans <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener noreferrer">Google Cloud</a>, activez les API Drive et Sheets.</li>
        <li>Créez un client OAuth de type « Application Web » avec cette origine JavaScript autorisée.
          <code id="origin">${esc(location.origin)}</code>
        </li>
        <li>En mode test, ajoutez le compte du restaurant aux utilisateurs de test. Collez uniquement l’identifiant client public ci-dessous.</li>
      </ol>
      <div class="fields">
        <label>Identifiant client Google
          <input required id="client" value="${esc(clientId)}" placeholder="…apps.googleusercontent.com" autocomplete="off" spellcheck="false">
        </label>
      </div>
      <p class="fine">Cet identifiant sera enregistré dans ce navigateur. Pour tous les appareils, renseignez le fichier config.js du site.${location.origin === 'https://zenandrollhaccp.github.io' ? '' : ' Pour GitHub Pages, autorisez aussi <code>https://zenandrollhaccp.github.io</code> sur ce même client.'}</p>
      <p id="settingError" class="error" role="alert"></p>
      <button type="submit" class="primary">Enregistrer la configuration</button>
    </form>`);
  $('settings').onsubmit = event => {
    event.preventDefault();
    const id = $('client').value.trim();
    if (!validClientId(id)) {
      $('settingError').textContent = 'Saisissez un identifiant client Web se terminant par .apps.googleusercontent.com.';
      return;
    }
    try {
      localStorage.setItem(clientKey, id);
      clientId = id;
      connectionDialog();
    } catch {
      $('settingError').textContent = 'Impossible de mémoriser cette configuration dans le navigateur.';
    }
  };
}

function connectionDialog() {
  if (!clientId) return setupDialog();
  let active = true;
  let connection;
  showDialog('Connexion Google', `
    <div class="dialog-body">
      <p>Choisissez le compte Google du restaurant. Utilisez toujours ce compte pour retrouver vos données sur un autre appareil.</p>
      <p class="fine">Zen &amp; Roll HACCP utilise uniquement les fichiers du registre dans Google Drive. Chaque compte a son propre registre.</p>
      <p id="authDetails" class="error" role="alert"></p>
      <button id="authenticate" class="google-btn" disabled>Chargement de Google…</button>
      ${!googleClientId ? '<button id="changeId" class="link">Modifier la configuration</button>' : ''}
    </div>`, () => {
      active = false;
      if (connection !== session?.google) connection?.logout();
    });
  const action = $('authenticate');
  const message = $('authDetails');
  const change = $('changeId');
  if (change) change.onclick = setupDialog;
  function failed(error) {
    if (!active) return;
    connection?.logout();
    connection = null;
    message.className = 'error';
    message.textContent = error.message;
    lockDialog(false);
    if (change) change.disabled = false;
    action.disabled = false;
    action.textContent = 'Réessayer';
    action.onclick = connectionDialog;
  }
  async function openRegister(mayCreate) {
    lockDialog(true);
    action.disabled = true;
    if (change) change.disabled = true;
    message.textContent = '';
    action.textContent = 'Ouverture du registre…';
    try {
      const ready = await withAccountLock('drive-' + connection.user.permissionId, () => connection.open(mayCreate));
      if (!active) return;
      if (!ready) {
        message.className = 'notice';
        const who = connection.user.emailAddress || connection.user.displayName || 'ce compte';
        message.textContent = connection.resuming
          ? 'La création du registre de ' + who + ' a été interrompue. Vous pouvez la reprendre.'
          : 'Aucun registre trouvé pour ' + who + '. Vérifiez le compte. Le site créera dans votre Drive privé un dossier Zen & Roll HACCP, un classeur Google Sheets et un dossier pour les étiquettes.';
        lockDialog(false);
        action.disabled = false;
        action.textContent = connection.resuming ? 'Terminer la création' : 'Créer mon registre';
        action.onclick = () => openRegister(true);
        return;
      }
      await enter(connection);
    } catch (error) {
      failed(error);
    }
  }
  async function start() {
    action.disabled = true;
    if (change) change.disabled = true;
    message.textContent = '';
    action.textContent = 'Connexion en cours…';
    try {
      connection = await authorize(clientId);
      if (!active) return connection.logout();
      const user = await connection.identify();
      if (!active) return;
      if (session?.google && session.google.user.permissionId !== user.permissionId) {
        throw new Error('Sélectionnez le compte déjà ouvert ou déconnectez-vous pour changer de registre.');
      }
      await openRegister(false);
    } catch (error) {
      failed(error);
    }
  }
  loadIdentity().then(() => {
    if (!active) return;
    action.textContent = 'Continuer avec Google';
    action.disabled = false;
    action.onclick = start;
  }).catch(failed);
}

window.addEventListener('online', () => sync(session));
window.addEventListener('offline', showStatus);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !session) return;
  if (session.google) void sync(session);
  else void session.db.all().then(rows => {
    if (!session || session.google) return;
    session.local = rows;
    render();
  });
});
setInterval(() => {
  if (session && displayDate !== day()) {
    displayDate = day();
    resetFilters();
  }
  showStatus();
}, 30000);

try {
  if (!clientId) clientId = localStorage.getItem(clientKey) || '';
  if (clientId) disconnect();
  else await enter();
} catch (error) {
  console.error(error);
  storageFailure();
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    toast('L’ouverture hors connexion est indisponible dans ce navigateur.');
  });
}
