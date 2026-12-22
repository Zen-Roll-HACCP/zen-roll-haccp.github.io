import { icon } from './icons.js';
import { day, time, dateText, normalize, entry, parseDegrees, preparePicture, revision, celsius, actions, unitId } from './records.js';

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
  else $('closeDialog').focus({preventScroll:true});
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
    $('formError').textContent = error.name === 'ChangedEntryError' ? error.message : error.name === 'QuotaExceededError'
      ? 'Espace insuffisant sur cet appareil. Libérez de l’espace et réessayez.'
      : 'Échec de l’enregistrement local. Vérifiez le stockage du navigateur et réessayez.';
    submit.disabled = false;
    lockDialog(false);
  }
}

export function addPhoto(save, row = null, loadPhoto) {
  let picture;
  let previewUrl;
  let active = true;
  const submitText = row ? 'Enregistrer les modifications' : 'Enregistrer la photo';
  showDialog(row ? 'Modifier le produit' : 'Ajouter une photo', `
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
      ${row ? reasonField() : ''}
      <p class="error" id="formError" role="alert"></p>
      <button type="submit" class="primary wide" id="submitEntry" disabled>${submitText}</button>
    </form>`, () => {
      active = false;
      if (previewUrl?.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      if (originalUrl?.startsWith('blob:')) URL.revokeObjectURL(originalUrl);
    });
  const image = $('previewImg');
  const submit = $('submitEntry');
  const pick = $('pick');
  const preview = $('preview');
  const error = $('formError');
  let originalUrl, replacing = false, preparing = false;
  const remove = $('removePhoto');
  const keep = document.createElement('button');
  keep.type = 'button';
  keep.className = 'link keep-picture';
  keep.textContent = 'Garder la photo d’origine';
  keep.hidden = true;
  if (row) {
    $('productName').value = row.name;
    $('productLot').value = row.lot;
    pick.after(keep);
    remove.classList.add('replace-picture');
    remove.setAttribute('aria-label','Remplacer la photo');
    remove.innerHTML = icon('camera',18) + ' Remplacer';
    keep.onclick = () => {
      if (preparing) return;
      replacing = false;
      if (previewUrl?.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
      previewUrl = picture = undefined;
      pick.hidden = keep.hidden = true;
      preview.hidden = false;
      image.alt = 'Photo d’origine';
      if (originalUrl) image.src = originalUrl;
      else image.removeAttribute('src');
      submit.disabled = false;
      error.textContent = '';
    };
    keep.onclick();
    loadPhoto(row).then(source => {
      if (!active) return;
      originalUrl = typeof source === 'string' ? source : URL.createObjectURL(source);
      if (!replacing) image.src = originalUrl;
    }).catch(() => { if (active && !replacing) image.alt = 'Aperçu indisponible'; });
  }

  async function selected(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    error.textContent = '';
    pick.querySelectorAll('button').forEach(button => button.disabled = true);
    preparing = keep.disabled = submit.disabled = true;
    submit.textContent = 'Préparation de la photo…';
    try {
      picture = await preparePicture(file);
      if (!active) return;
      previewUrl = URL.createObjectURL(picture);
      image.src = previewUrl;
      image.alt = 'Nouvelle photo';
      pick.hidden = true;
      preview.hidden = false;
      submit.disabled = false;
    } catch (err) {
      error.textContent = err.message;
    } finally {
      preparing = keep.disabled = false;
      submit.disabled = !picture && !row;
      submit.textContent = submitText;
      pick.querySelectorAll('button').forEach(button => button.disabled = false);
    }
  }

  for (const source of ['camera', 'gallery']) {
    const input = $(source + 'File');
    $(source).onclick = () => input.click();
    input.onchange = selected;
  }
  $('removePhoto').onclick = () => {
    if (row) {
      keep.hidden = false;
      replacing = true;
    }
    if (previewUrl?.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
    image.removeAttribute('src');
    preview.hidden = true;
    pick.hidden = false;
    submit.disabled = !row;
    picture = undefined;
  };
  $('newPhoto').onsubmit = event => {
    event.preventDefault();
    if (preparing || (!picture && !row)) return;
    const name = $('productName').value.trim() || 'Étiquette produit';
    const lot = $('productLot').value.trim();
    if (row) return submitRevision(save, row, 'edit', {name,lot}, picture);
    commit(save, [entry('photo', name, {lot})], picture);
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

function reasonField(action = 'correction') {
  return `<label class="optional-note">Motif de la ${action} <span>(facultatif)</span>
    <input id="reason" maxlength="160" placeholder="Ex. Erreur de saisie" autocomplete="off">
  </label>`;
}

function submitRevision(save, row, action, fields = {}, picture) {
  const change = revision(row, action, fields, $('reason')?.value || '', Boolean(picture));
  if (!change) {
    $('formError').textContent = 'Aucune modification à enregistrer.';
    return;
  }
  change.previousId = row.revisionId || '';
  commit(save, [change], picture);
}

function describe(data) {
  return [data.name, data.value != null ? celsius(data.value) : data.lot ? 'Lot ' + data.lot : 'Sans lot', data.note]
    .filter(Boolean).join(' · ');
}

function logDetails(row) {
  if (!row.history?.length) return '';
  const items = row.history.map(change => {
    const old = change.action === 'edit' ? 'Avant la correction · ' + describe(change.before) : '';
    return `<li><strong>${actions[change.action]}</strong>
      <time>${dateText(day(change.at))} · ${time(change.at)}</time>
      ${old ? '<span>' + escapeText(old) + '</span>' : ''}
      ${change.replacement ? '<span>Photo remplacée</span>' : ''}
      ${change.reason ? '<span>' + escapeText(change.reason) + '</span>' : ''}
    </li>`;
  }).join('');
  return `<details class="changes"><summary>Historique des modifications (${row.history.length})</summary>
    <ol>${items}</ol></details>`;
}

function editReading(row, units, save) {
  const current = unitId(row);
  const choices = units.filter(u => u.active || u.equipmentId === current);
  const options = choices.map(unit => `<option value="${escapeText(unit.equipmentId)}"
    ${unit.equipmentId === current ? 'selected' : ''}>${escapeText(unit.name)}${unit.active ? '' : ' (archivé)'}</option>`).join('');
  showDialog('Modifier le relevé', `
    <form class="dialog-body" id="editReading">
      ${clockLine(row.at)}
      <div class="fields">
        <label>Équipement
          <span class="unit-select"><select id="deviceChoice" required>${options}</select>${icon('down',18)}</span>
        </label>
        <label>Température (°C)
          <input required id="correctedValue" type="text" inputmode="decimal" maxlength="5" autocomplete="off"
            value="${escapeText(row.value.toFixed(1).replace('.',','))}">
        </label>
        <label>Observation <span>(facultatif)</span>
          <input id="correctedNote" maxlength="240" autocomplete="off" value="${escapeText(row.note)}">
        </label>
        ${reasonField()}
      </div>
      <p class="error" id="formError" role="alert"></p>
      <button type="submit" class="primary" id="submitEntry">Enregistrer les modifications</button>
    </form>`);
  $('editReading').onsubmit = event => {
    event.preventDefault();
    const equipmentId = $('deviceChoice').value;
    const device = choices.find(u => u.equipmentId === equipmentId);
    if (!device) return;
    const value = parseDegrees($('correctedValue').value);
    if (value === null) {
      $('formError').textContent = 'Saisissez une température avec une décimale au maximum, par exemple 2,5.';
      $('correctedValue').focus();
      return;
    }
    submitRevision(save, row, 'edit', {
      value, note: $('correctedNote').value.trim(), equipmentId,
      name: equipmentId === current ? row.name : device.name
    });
  };
}

function confirmRemoval(row, save, back) {
  const picture = row.kind === 'photo';
  showDialog(picture ? 'Supprimer cette fiche ?' : 'Supprimer ce relevé ?', `
    <form class="dialog-body" id="deleteForm">
      <div class="account-info"><strong>${escapeText(describe(row))}</strong>${clockLine(row.at)}</div>
      <p class="fine">Vous pourrez restaurer ${picture ? 'cette fiche' : 'ce relevé'} depuis la corbeille.
        ${picture ? 'La photo est conservée.' : 'Ce relevé ne sera plus pris en compte dans le suivi.'}</p>
      ${reasonField('suppression')}
      <p class="error" id="formError" role="alert"></p>
      <div class="entry-actions">
        <button type="button" class="secondary" id="cancelDelete">Annuler</button>
        <button type="submit" id="submitEntry" class="primary destructive">${icon('trash',18)} Supprimer</button>
      </div>
    </form>`);
  $('cancelDelete').onclick = back;
  $('deleteForm').onsubmit = e => { e.preventDefault(); submitRevision(save, row, 'delete'); };
  $('cancelDelete').focus({preventScroll:true});
}

export async function showEntry(row, loadPhoto, save, units) {
  let open = true;
  let url;
  const picture = row.kind === 'photo';
  const content = picture ? `<button class="detail-photo" id="detailPhoto" aria-label="Agrandir la photo" disabled>Chargement…</button>
      <div class="detail-meta"><p>Lot <strong>${escapeText(row.lot || 'Non renseigné')}</strong></p></div>`
    : `<div class="reading-detail">${icon('thermo',28)}<strong>${celsius(row.value)}</strong></div>
      ${row.note ? '<p class="detail-note">' + escapeText(row.note) + '</p>' : ''}`;
  showDialog(row.name, `
    <div class="dialog-body">
      ${content}
      ${clockLine(row.at)}
      ${row.pending ? '<span class="pending">' + icon('pending', 17) + ' À synchroniser</span>' : ''}
      ${logDetails(row)}
      ${row.deleted ? `<p class="error" id="formError" role="alert"></p>
        <button type="button" class="primary" id="submitEntry">${icon('restore')} Restaurer</button>` :
        `<div class="entry-actions">
          <button type="button" class="secondary danger" id="deleteEntry">${icon('trash',18)} Supprimer</button>
          <button type="button" class="primary" id="editEntry">${icon('edit',18)} Modifier</button>
        </div>`}
    </div>`, () => {
      open = false;
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    });
  if (row.deleted) $('submitEntry').onclick = () => submitRevision(save,row,'restore');
  else {
    $('editEntry').onclick = () => picture ? addPhoto(save,row,loadPhoto) : editReading(row,units,save);
    $('deleteEntry').onclick = () => confirmRemoval(row, save, () => showEntry(row,loadPhoto,save,units));
  }
  if (!picture) return;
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
