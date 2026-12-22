import { googleClientId } from './config.js';
import { savedAccount, savedAccess, forgetAccount, lastSection, rememberSection, logoutKey } from './session.js';
import { authorize, loadIdentity, validClientId, withAccountLock, GoogleRegister } from './google.js';
import { openRecords, day, dayName, daysAgo, dateText, time, celsius, normalize, equipmentList, unitId, currentRows } from './records.js';
import { icon } from './icons.js';
import { $, escapeText as esc, addPhoto, showEntry, addTemperatures, manageEquipment, showDialog, lockDialog } from './dialogs.js';

const clientKey = 'zen-roll:oauth:' + new URL('.', import.meta.url).pathname;
const initialLimit = 24;
let clientId = googleClientId.trim();
let session;
let section = 'photos';
let inTrash = false;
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
  if (reconnect && navigator.onLine && !session.loginPrepared) {
    session.loginPrepared = true;
    void loadIdentity().catch(() => {});
  }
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
    if (!rows.has(local.id)) rows.set(local.id, {...local, pending: true});
  }
  return currentRows(rows.values()).sort((a,b) => b.at.localeCompare(a.at));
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
  const ws = session;
  // Une photo remplacée possède un nouveau fichier, mais conserve sa fiche.
  const source = row.localImage;
  const key = source ? 'local:' + source : row.id + ':' + row.fileId;
  if (!images.has(key)) {
    if (images.size >= 32) images.delete(images.keys().next().value);
    const loading = source ? ws.db.photo(source) : ws.google.image(row.fileId, row.id);
    images.set(key, loading);
  }
  try {
    const file = await images.get(key);
    if (!file) throw new Error('Photo introuvable.');
    return file;
  } catch (error) {
    if (ws === session) images.delete(key);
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
  return `<button type="button" class="reading" data-open="${esc(row.id)}" aria-haspopup="dialog">
    <time>${icon('clock', 16)}${time(row.at)}</time>
    <strong>${esc(row.name)} ${waitLabel(row)}</strong>
    <span class="note">${esc(row.note)}</span>
    <b>${celsius(row.value)}</b>
    <span class="row-control" aria-hidden="true">${icon(inTrash ? 'restore' : 'dots',20)}</span>
  </button>`;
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
    if (row.kind !== (photos ? 'photo' : 'temp') || Boolean(row.deleted) !== inTrash) return false;
    if (inTrash) return true;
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
  if (!photos && !inTrash && $('historyTitle').hidden) {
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
  const photos = section === 'photos';
  const deletedCount = allRows().filter(row => row.deleted && row.kind === (photos ? 'photo' : 'temp')).length;
  if (!deletedCount) inTrash = false;
  const title = inTrash ? (photos ? 'Produits supprimés' : 'Relevés supprimés') : photos ? 'Traçabilité photo' : 'Températures';
  $('trashTools').hidden = !deletedCount;
  $('trashInfo').hidden = !inTrash;
  $('toggleTrash').innerHTML = inTrash ? (photos ? 'Retour aux produits' : 'Retour aux relevés')
    : icon('trash',17) + ' Corbeille (' + deletedCount + ')';
  $('register').classList.toggle('in-trash',inTrash);
  $('modules').hidden = false;
  $('register').hidden = false;
  $('loggedOut').hidden = $('loading').hidden = true;
  $('account').classList.add('connected');
  $('accountName').textContent = session.google.user.displayName || 'Mon compte';
  $('avatar').innerHTML = icon('cloud');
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
  $('add').hidden = !session.loaded;
  if (!photos && !inTrash) renderLatest();
  if (inTrash) {
    $('add').hidden = $('toolbar').hidden = $('latest').hidden = $('historyTitle').hidden = true;
  }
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
  rememberSection(section);
  inTrash = false;
  resetFilters();
};
$('toggleTrash').onclick = () => {
  inTrash = !inTrash;
  resetFilters();
  $('pageTitle').scrollIntoView({block:'nearest'});
};
$('entries').onclick = event => {
  const open = event.target.closest('[data-open]');
  if (!open) return;
  const row = allRows().find(item => item.id === open.dataset.open);
  if (row) showEntry(row, photoSource, save, row.kind === 'temp' ? units() : []);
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
    if (inform && session === ws && !ws.repeat) toast('Registre synchronisé avec Google');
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
  const change = entries[0].kind === 'revision' ? entries[0] : null;
  if (change) {
    const row = allRows().find(r => r.id === change.targetId);
    if (!row || (row.revisionId || '') !== change.previousId) {
      const error = new Error('La fiche a changé depuis son ouverture. Fermez cette fenêtre puis rouvrez la fiche.');
      error.name = 'ChangedEntryError';
      throw error;
    }
  }
  await ws.db.add(entries, picture);
  ws.local = await ws.db.all();
  if (ws !== session) return;
  if (change) render();
  else resetFilters();
  const result = change ? ({
    edit: 'Modification enregistrée', delete: 'Déplacé dans la corbeille', restore: 'Restauration effectuée'
  })[change.action] : 'Enregistré sur cet appareil';
  toast(result + ' · En attente de Google');
  void sync(ws, true);
}

// Le seul écran public est la connexion. Le registre n'est rendu qu'après
// contrôle du compte et des identifiants Drive par Google.
let profile = null;
let generation = 0;
let retryResume = false;

function clearWorkspace() {
  const previous = session;
  session = null;
  inTrash = false;
  previous?.google.logout();
  previous?.db.close();
  releaseImages();
  images.clear();
  $('modal').close();
  $('viewer').close();
  $('toggleTrash').replaceChildren();
  $('entries').replaceChildren();
  $('latest').replaceChildren();
  $('query').value = '';
  $('fridgeFilter').replaceChildren();
  $('status').hidden = $('register').hidden = $('topbar').hidden = true;
  $('accountName').textContent = 'Mon compte';
  $('toast').hidden = true;
  document.body.classList.add('signed-out');
}

function disconnect(broadcast = true) {
  generation++;
  retryResume = false;
  forgetAccount(broadcast);
  profile = null;
  clearWorkspace();
  welcome();
}

function welcome(message = '') {
  document.title = 'Zen & Roll HACCP · Connexion';
  $('loading').hidden = true;
  $('loggedOut').hidden = false;
  const valid = validClientId(clientId);
  const known = valid && profile?.email;
  const configurable = !googleClientId.trim();
  $('loggedOut').innerHTML = `
    <div class="access-panel">
      <img class="access-brand" src="./media/zen-roll.webp" alt="Zen &amp; Roll" width="246" height="82">
      <h1>Registre HACCP</h1>
      <p class="access-summary">Photos des étiquettes et relevés de température du restaurant.</p>
      ${message ? '<p class="warning" role="alert">' + esc(message) + '</p>' : ''}
      ${retryResume ? '<button id="resume" class="primary wide">' + icon('refresh') + ' Reprendre la session</button>' : ''}
      ${known ? '<div class="known-user">' + icon('user',19) + '<strong>' + esc(profile.email) + '</strong></div>' : ''}
      ${valid ? `
        <button id="startGoogle" class="google-btn wide">${icon('cloud')} Continuer avec Google</button>
        <label class="remember"><input id="remember" type="checkbox" ${profile?.remember ? 'checked' : ''}>
          <span>Mémoriser ce compte sur cet appareil<small>Le compte sera proposé pendant 30 jours.</small></span>
        </label>
        ${known || retryResume ? '<button class="link switch" id="switchAccount">Utiliser un autre compte</button>' : ''}
        ${configurable ? '<button class="link config-link" id="settingsLink">' + icon('adjust',16) + ' Configuration Google</button>' : ''}
      ` : `
        <button id="startGoogle" class="primary wide">${icon('adjust',20)} Configurer Google</button>
        <p class="access-help">Pour la première connexion sur cet appareil, renseignez l’identifiant client du restaurant.</p>
      `}
    </div>`;
  $('startGoogle').onclick = valid ? connectionDialog : setupDialog;
  if ($('settingsLink')) $('settingsLink').onclick = setupDialog;
  if ($('switchAccount')) $('switchAccount').onclick = () => disconnect(false);
  if ($('resume')) $('resume').onclick = boot;
  // Précharger le client permet au premier appui d’ouvrir directement la fenêtre Google.
  if (valid && navigator.onLine) void loadIdentity().catch(() => {});
}

async function enter(google, resumed, remember, attempt) {
  const key = 'drive-' + google.user.permissionId;
  const db = await openRecords(key);
  let local;
  try { local = await db.all(); } catch (error) { db.close(); throw error; }
  if (attempt !== generation) { db.close(); google.logout(); return; }
  const returning = resumed || session?.key === key || profile?.userId === google.user.permissionId;
  const nextSection = returning ? lastSection() : 'photos';
  let saved = true;
  if (!resumed) {
    forgetAccount();
    saved = await google.remember(clientId, remember);
    if (attempt !== generation) { forgetAccount(); db.close(); google.logout(); return; }
  }
  profile = {userId:google.user.permissionId, email:google.user.emailAddress, remember};
  retryResume = false;
  clearWorkspace();
  session = {db, google, local, loaded:false, remote:[], key, syncing:false, repeat:false, issue:''};
  document.body.classList.remove('signed-out');
  $('loggedOut').replaceChildren();
  $('topbar').hidden = false;
  section = nextSection;
  rememberSection(section);
  resetFilters();
  if (!saved) toast('Connexion réussie. Ce navigateur ne permet pas de mémoriser la session.');
  void sync(session);
}

async function boot() {
  const attempt = ++generation;
  retryResume = false;
  $('loggedOut').hidden = true;
  $('loading').hidden = false;
  if (!clientId) {
    try { clientId = localStorage.getItem(clientKey) || ''; } catch { /* configuration manuelle */ }
  }
  if (!validClientId(clientId)) return welcome();
  profile = await savedAccount(clientId);
  if (attempt !== generation) return;
  let google;
  try {
    google = await GoogleRegister.resume(clientId);
    if (attempt !== generation) { google?.logout(); return; }
    if (!google) return welcome();
    await enter(google, true, !!profile?.remember, attempt);
  } catch (error) {
    google?.logout();
    if (attempt !== generation) return;
    retryResume = Boolean(await savedAccess(clientId));
    if (attempt !== generation) return;
    welcome(navigator.onLine ? error.message : 'Hors ligne. Reconnectez-vous à Internet pour retrouver le registre.');
  }
}

function accountDialog() {
  if (!session) return;
  const {google, local, last} = session;
  const description = last ? 'Dernière synchronisation à ' + time(last) + '.' : 'Synchronisation à terminer.';
  showDialog('Compte et données', `
    <div class="dialog-body">
      <div class="account-info">
        <strong>${esc(google.user.emailAddress || google.user.displayName || 'Mon compte')}</strong>
        <p>${description}</p>
      </div>
      ${local.length ? '<p class="warning">En attente sur cet appareil : ' + local.length + '. Rouvrez ce compte pour terminer l’envoi.</p>' : ''}
      <div class="account-actions">
        ${google.expired ? `<button class="google-btn" id="connect">${icon('cloud')} Se reconnecter à Google</button>`
        : `<button class="secondary" id="refresh">${icon('refresh')}Synchroniser maintenant</button>
          <a target="_blank" rel="noopener noreferrer" class="link" href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(google.bookId)}/edit">Ouvrir le classeur Google Sheets</a>
          <a target="_blank" rel="noopener noreferrer" class="link" href="https://drive.google.com/drive/folders/${encodeURIComponent(google.photoFolder)}">Ouvrir les photos dans Drive</a>`}
        <button id="signOut" class="secondary">Se déconnecter</button>
      </div>
      <p class="fine">La déconnexion oublie ce compte sur cet appareil. Les saisies en attente restent associées à ce compte.</p>
    </div>`);
  if ($('connect')) $('connect').onclick = connectionDialog;
  if ($('refresh')) $('refresh').onclick = () => {
    $('modal').close();
    void sync(session, true);
  };
  $('signOut').onclick = () => disconnect();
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
      <p class="fine">Cet identifiant sera enregistré dans ce navigateur. Pour tous les appareils, renseignez le fichier config.js du site.${location.origin === 'https://zen-roll-haccp.github.io' ? '' : ' Pour GitHub Pages, autorisez aussi <code>https://zen-roll-haccp.github.io</code> sur ce même client.'}</p>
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
      if (clientId !== id) {
        forgetAccount();
        retryResume = false;
        profile = null;
      }
      clientId = id;
      $('modal').close();
      welcome();
    } catch {
      $('settingError').textContent = 'Impossible de mémoriser cette configuration dans le navigateur.';
    }
  };
}

function connectionDialog() {
  if (!validClientId(clientId)) return setupDialog();
  const attempt = generation;
  const remember = $('remember')?.checked ?? !!profile?.remember;
  const expected = session?.google.user || profile;
  const email = expected?.emailAddress || expected?.email || '';
  const expectedId = expected?.permissionId || expected?.userId;
  let active = true;
  let connection;
  showDialog('Connexion Google', `
    <div class="dialog-body">
      <p>Choisissez le compte Google du restaurant. Utilisez toujours ce compte pour retrouver vos données sur un autre appareil.</p>
      <p class="fine">Zen &amp; Roll HACCP utilise uniquement les fichiers du registre dans Google Drive. Chaque compte a son propre registre.</p>
      <p id="authDetails" class="error" role="alert"></p>
      <button id="authenticate" class="google-btn" disabled>Chargement de Google…</button>
      ${!session && !googleClientId ? '<button id="changeId" class="link">Modifier la configuration</button>' : ''}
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
      await enter(connection, false, remember, attempt);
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
      connection = await authorize(clientId, email);
      if (!active) return connection.logout();
      const user = await connection.identify();
      if (!active) return;
      if (expectedId && expectedId !== user.permissionId) {
        throw new Error(session ? 'Reconnectez le compte ouvert ou déconnectez-vous pour en changer.'
          : 'Ce compte est différent. Fermez la fenêtre puis choisissez « Utiliser un autre compte ».');
      }
      await openRegister(false);
    } catch (error) {
      failed(error);
    }
  }
  if (globalThis.google?.accounts?.oauth2) return void start();
  loadIdentity().then(() => {
    if (!active) return;
    action.textContent = 'Continuer avec Google';
    action.disabled = false;
    action.onclick = start;
  }).catch(failed);
}

window.addEventListener('online', () => {
  if (session) void sync(session);
  else if (retryResume && !$('modal').open) void boot();
});
window.addEventListener('offline', showStatus);
window.addEventListener('storage', event => {
  if (event.key === logoutKey || (event.key === clientKey && !googleClientId.trim())) {
    if (event.key === clientKey) clientId = event.newValue || '';
    disconnect(false);
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && session) void sync(session);
});
setInterval(() => {
  if (session && displayDate !== day()) {
    displayDate = day();
    resetFilters();
  }
  showStatus();
}, 30000);

await boot();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    toast('L’ouverture hors connexion est indisponible dans ce navigateur.');
  });
}
