import { icon } from './icons.js';
import { day, time, dateText, normalize, entry, parseDegrees, preparePicture } from './records.js';

export const $ = id => document.getElementById(id);
export const escapeText = text => String(text ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const modal = $('modal');
const viewer = $('viewer');
let cleanup;

export function showDialog(title, body, release) {
  cleanup?.();
  cleanup = release;
  modal.innerHTML = `
    <div class="dialog-head">
      <h2 id="modalTitle">${escapeText(title)}</h2>
      <button type="button" class="round" id="closeDialog" aria-label="Fermer">${icon('close')}</button>
    </div>
    ${body}`;
  $('closeDialog').onclick = () => modal.close();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}

modal.addEventListener('close', () => {
  if (modal.open) return;
  cleanup?.();
  cleanup = undefined;
  modal.replaceChildren();
});
modal.addEventListener('click', event => {
  if (event.target !== modal || $('closeDialog').disabled) return;
  const bounds = modal.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
    modal.close();
  }
});
modal.addEventListener('cancel', event => {
  if ($('closeDialog')?.disabled) event.preventDefault();
});

export function lockDialog(locked) {
  const close = $('closeDialog');
  if (close) close.disabled = locked;
}

function clockLine(at) {
  return `<div class="time">${icon('calendar', 18)} ${dateText(day(at))} · ${time(at)}</div>`;
}

async function commit(save, entries, picture) {
  const submit = $('submitEntry');
  if (submit.disabled) return;
  submit.disabled = true;
  lockDialog(true);
  try {
    await save(entries, picture);
    modal.close();
  } catch (error) {
    $('formError').textContent = error.name === 'QuotaExceededError'
      ? 'Espace insuffisant sur cet appareil. Libérez de l’espace et réessayez.'
      : 'Échec de l’enregistrement local. Vérifiez le stockage du navigateur et réessayez.';
    submit.disabled = false;
    lockDialog(false);
  }
}

export function addPhoto(save) {
  let picture;
  let previewUrl;
  let active = true;
  showDialog('Ajouter une photo', `
    <form class="dialog-body" id="newPhoto">
      <div id="pick" class="photo-input">
        <button type="button" id="camera"><span class="round">${icon('camera', 26)}</span>Prendre une photo</button>
        <button type="button" class="link" id="gallery">Choisir dans la galerie</button>
      </div>
      <input id="cameraFile" type="file" accept="image/*" capture="environment" hidden>
      <input id="galleryFile" type="file" accept="image/*" hidden>
      <div class="photo-preview" id="preview" hidden>
        <img id="previewImg" alt="Aperçu de l’étiquette">
        <button type="button" id="removePhoto" class="round" aria-label="Retirer la photo">${icon('close')}</button>
      </div>
      <div class="fields">
        <label>Produit <span>(facultatif)</span>
          <input id="productName" placeholder="Ex. Saumon frais" maxlength="100" autocomplete="off">
        </label>
        <label>Numéro de lot <span>(facultatif)</span>
          <input id="productLot" placeholder="Ex. SA258" maxlength="80" autocomplete="off" autocapitalize="characters">
        </label>
      </div>
      <p class="error" id="formError" role="alert"></p>
      <button type="submit" class="primary wide" id="submitEntry" disabled>Enregistrer la photo</button>
    </form>`, () => {
      active = false;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    });
  const image = $('previewImg');
  const submit = $('submitEntry');
  const pick = $('pick');
  const preview = $('preview');
  const error = $('formError');

  async function selected(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    error.textContent = '';
    pick.querySelectorAll('button').forEach(button => button.disabled = true);
    submit.textContent = 'Préparation de la photo…';
    try {
      picture = await preparePicture(file);
      if (!active) return;
      previewUrl = URL.createObjectURL(picture);
      image.src = previewUrl;
      pick.hidden = true;
      preview.hidden = false;
      submit.disabled = false;
    } catch (err) {
      error.textContent = err.message;
    } finally {
      submit.textContent = 'Enregistrer la photo';
      pick.querySelectorAll('button').forEach(button => button.disabled = false);
    }
  }

  for (const source of ['camera', 'gallery']) {
    const input = $(source + 'File');
    $(source).onclick = () => input.click();
    input.onchange = selected;
  }
  $('removePhoto').onclick = () => {
    URL.revokeObjectURL(previewUrl);
    image.removeAttribute('src');
    preview.hidden = true;
    pick.hidden = false;
    submit.disabled = true;
    picture = undefined;
  };
  $('newPhoto').onsubmit = event => {
    event.preventDefault();
    if (!picture) return;
    const name = $('productName').value.trim() || 'Étiquette produit';
    commit(save, [entry('photo', name, {lot: $('productLot').value.trim()})], picture);
  };
}

function zoom(url) {
  viewer.innerHTML = `
    <div class="viewer-tools">
      <button class="round" id="toggleZoom" aria-label="Agrandir">${icon('zoom')}</button>
      <button class="round" id="exitViewer" aria-label="Fermer la photo">${icon('close')}</button>
    </div>
    <div id="zoom-area"><img alt="Photo du produit"></div>`;
  const area = $('zoom-area');
  const toggle = $('toggleZoom');
  area.querySelector('img').src = url;
  toggle.onclick = area.onclick = event => {
    const ratio = event.currentTarget === toggle ? 0.5 : event.clientX / area.clientWidth;
    const img = area.querySelector('img').getBoundingClientRect();
    const vertical = event.currentTarget === toggle ? 0.5 : (event.clientY - img.top) / img.height;
    const large = area.classList.toggle('large');
    toggle.innerHTML = icon(large ? 'reduce' : 'zoom');
    toggle.setAttribute('aria-label', large ? 'Réduire' : 'Agrandir');
    if (large) {
      area.scrollLeft = ratio * area.scrollWidth - area.clientWidth / 2;
      area.scrollTop = vertical * area.scrollHeight - area.clientHeight / 2;
    }
  };
  $('exitViewer').onclick = () => viewer.close();
  viewer.onclose = () => viewer.replaceChildren();
  viewer.showModal();
}

export async function showPhoto(row, loadPhoto) {
  let open = true;
  let url;
  showDialog(row.name, `
    <div class="dialog-body">
      <button class="detail-photo" id="detailPhoto" aria-label="Agrandir la photo" disabled>Chargement…</button>
      <div class="detail-meta">
        <p>Lot <strong>${escapeText(row.lot || 'Non renseigné')}</strong></p>
        ${row.pending ? '<span class="pending">' + icon('pending', 17) + ' À synchroniser</span>' : ''}
      </div>
      ${clockLine(row.at)}
    </div>`, () => {
      open = false;
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    });
  const target = $('detailPhoto');
  try {
    const photo = await loadPhoto(row);
    if (!open) return;
    url = typeof photo === 'string' ? photo : URL.createObjectURL(photo);
    target.innerHTML = `<img alt="Étiquette du produit"><span class="round">${icon('zoom')}</span>`;
    target.querySelector('img').src = url;
    target.disabled = false;
    target.onclick = () => zoom(url);
  } catch (err) {
    target.textContent = err.message;
  }
}

// Seules les lignes modifiées sont ajoutées au journal des équipements.
// Un archivage est réversible et ne touche jamais aux températures.
export function manageEquipment(units, save) {
  showDialog(units.length ? 'Gérer les équipements' : 'Mes équipements', `
    <form class="dialog-body" id="unitForm">
      <p class="fine">${units.length
        ? 'Modifiez les noms ou archivez les appareils inutilisés. Les anciens relevés resteront consultables.'
        : 'Saisissez les noms que vous utilisez en cuisine. Vous les retrouverez à chaque relevé.'}</p>
      <div id="unitList"></div>
      <button class="link" id="anotherUnit" type="button">${icon('plus',18)} Ajouter un équipement</button>
      <p id="formError" class="error" role="alert"></p>
      <button class="primary" id="submitEntry" type="submit">Enregistrer la liste</button>
    </form>`);
  const fields = new Map(), list = $('unitList'), error = $('formError');
  function addLine(original) {
    const row = document.createElement('div');
    row.className = 'equipment-row';
    const name = original?.name || '';
    row.innerHTML = `<input type="text" maxlength="48" autocomplete="off" placeholder="Nom de l’équipement"
       aria-label="${original ? 'Nom de ' + escapeText(name) : 'Nom du nouvel équipement'}" value="${escapeText(name)}">
      <button type="button" class="link"></button>`;
    const field = row.querySelector('input'), button = row.querySelector('button');
    const data = {original, active: original?.active ?? true};
    function draw() {
      field.disabled = !data.active;
      row.classList.toggle('retired', !data.active);
      const action = original ? (data.active ? 'Archiver' : 'Réactiver') : 'Retirer';
      button.textContent = action;
      button.setAttribute('aria-label', action + ' ' + (name || 'cette ligne'));
    }
    button.onclick = () => {
      error.textContent = '';
      if (!original) {
        row.remove();
        fields.delete(field);
        if (!fields.size) addLine().focus();
        return;
      }
      data.active = !data.active;
      draw();
    };
    draw();
    fields.set(field, data);
    list.append(row);
    return field;
  }
  units.forEach(addLine);
  if (!units.length) addLine().focus();
  $('anotherUnit').onclick = () => addLine().focus();
  $('unitForm').onsubmit = event => {
    event.preventDefault();
    error.textContent = '';
    const used = new Set(), entries = [];
    for (const [field, {original, active}] of fields) {
      const name = field.value.trim().replace(/\s+/g, ' ');
      const key = normalize(name);
      if (active && (!key || used.has(key))) {
        error.textContent = key ? 'Ce nom est déjà utilisé. Choisissez un nom différent.' : 'Donnez un nom à chaque équipement.';
        field.focus();
        return;
      }
      if (active) used.add(key);
      const label = active ? name : original.name;
      if (original && original.active === active && original.name === label) continue;
      const at = new Date(Math.max(Date.now(), original?.updated ? Date.parse(original.updated)+1 : 0)).toISOString();
      entries.push(entry('equipment', label, {
        at, active, equipmentId: original?.equipmentId || crypto.randomUUID()
      }));
    }
    if (!entries.length) return modal.close();
    commit(save, entries);
  };
}

export function addTemperatures(units, save) {
  showDialog('Relever les températures', `
    <form class="dialog-body" id="newReadings">
      <p class="fine">Renseignez les appareils contrôlés. Les cases vides sont ignorées.</p>
      <div class="temp-rows" id="tempRows"></div>
      <label class="optional-note">Observation commune <span>(facultatif)</span>
        <input id="tempNote" maxlength="240" placeholder="Ex. Thermomètre remplacé">
      </label>
      <p class="error" id="formError" role="alert"></p>
      <button type="submit" class="primary" id="submitEntry">Enregistrer les relevés</button>
    </form>`);
  const rows = $('tempRows');
  function addUnit({name, equipmentId}) {
    const unit = document.createElement('div');
    unit.className = 'temp-row';
    unit.dataset.equipment = equipmentId;
    const label = escapeText(name);
    unit.innerHTML = `
      <strong>${label}</strong>
      <div class="temp-val">
        <button class="round" type="button" aria-label="Diminuer de 0,1 degré pour ${label}">${icon('minus')}</button>
        <div class="value-wrap">
          <input class="degrees" type="text" aria-label="Température en degrés Celsius pour ${label}" placeholder="—" inputmode="decimal" maxlength="5" autocomplete="off">
          <span>°C</span>
        </div>
        <button class="round" type="button" aria-label="Augmenter de 0,1 degré pour ${label}">${icon('plus')}</button>
      </div>`;
    const input = unit.querySelector('.degrees');
    unit.querySelectorAll('button').forEach((btn, index) => {
      btn.onclick = () => {
        const value = input.value ? parseDegrees(input.value) : 0;
        if (value === null) return input.focus();
        const adjusted = (Math.round(value * 10) + (index ? 1 : -1)) / 10;
        if (Math.abs(adjusted) < 100) input.value = adjusted.toFixed(1).replace('.', ',');
      };
    });
    rows.append(unit);
    return unit;
  }
  units.forEach(addUnit);
  $('newReadings').onsubmit = event => {
    event.preventDefault();
    const errors = $('formError');
    const entries = [];
    function invalid(message, field) {
      errors.textContent = message;
      field.focus();
    }
    const note = $('tempNote').value.trim();
    const at = new Date().toISOString();
    for (const unit of rows.children) {
      const field = unit.querySelector('.degrees');
      if (!field.value.trim()) continue;
      const name = unit.querySelector('strong').textContent;
      const value = parseDegrees(field.value);
      if (value === null) return invalid('Saisissez une température avec une décimale au maximum, par exemple 2,5.', field);
      entries.push(entry('temp', name, {at, value, note, equipmentId: unit.dataset.equipment}));
    }
    if (!entries.length) return invalid('Saisissez au moins une température.', rows.querySelector('.degrees'));
    commit(save, entries);
  };
}
