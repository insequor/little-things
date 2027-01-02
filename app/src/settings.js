import './style.css';
import './brand.js';
import { initializeAuth, isAuthConfigured, signIn, signOut } from './auth.js';
import { createList, loadList, loadLists, updateList } from './storage.js';
import { defaultDateTimeField } from './entry-date.js';
import { navigate, runBusy } from './busy.js';
import { isQuantityUnit, quantityMeasures, quantityUnits } from './quantity.js';

const editingListId = new URLSearchParams(window.location.search).get('id');
const elements = {
  authButton: document.querySelector('#auth-button'),
  welcomeSignin: document.querySelector('#welcome-signin'),
  accountLabel: document.querySelector('#account-label'),
  setupNotice: document.querySelector('#setup-notice'),
  signedOutPanel: document.querySelector('#signed-out-panel'),
  settingsPanel: document.querySelector('#settings-panel'),
  form: document.querySelector('#list-form'),
  pageTitle: document.querySelector('#page-title'),
  pageCopy: document.querySelector('#page-copy'),
  name: document.querySelector('#list-name'),
  description: document.querySelector('#list-description'),
  idPreview: document.querySelector('#list-id-preview'),
  idHelp: document.querySelector('#list-id-help'),
  fieldRows: document.querySelector('#field-rows'),
  defaultField: document.querySelector('#default-field'),
  fieldListTitle: document.querySelector('#field-list-title'),
  fieldHelp: document.querySelector('#field-help'),
  addField: document.querySelector('#add-field'),
  saveList: document.querySelector('#save-list'),
  cancel: document.querySelector('#cancel-settings'),
  status: document.querySelector('#status-message'),
};

const fieldTypes = [
  ['text', 'Text'],
  ['number', 'Number'],
  ['quantity', 'Quantity'],
  ['date-time', 'Date / time'],
  ['duration', 'Duration'],
  ['boolean', 'Yes / no'],
  ['photo', 'Photo'],
  ['audio', 'Audio'],
];

let existingListIds = new Set();
let listIdsLoaded = false;
let loadedList;

function showStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('is-error', isError);
}

function listIdBase(name) {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '') || 'list';
}

function makeListId(name) {
  const base = listIdBase(name);
  let candidate = base;
  let suffix = 2;
  while (existingListIds.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

function updateIdPreview() {
  if (editingListId) return;
  const name = elements.name.value.trim();
  elements.idPreview.textContent = name ? makeListId(name) : 'Generated from the display name';
}

function updateSaveButton() {
  elements.saveList.disabled = editingListId ? !loadedList : !listIdsLoaded;
}

function setSignedIn(account) {
  const signedIn = Boolean(account);
  elements.accountLabel.textContent = signedIn ? account.name || account.username : 'Not signed in';
  elements.authButton.textContent = signedIn ? 'Sign out' : 'Sign in';
  elements.authButton.hidden = !isAuthConfigured;
  elements.signedOutPanel.hidden = signedIn;
  elements.settingsPanel.hidden = !signedIn;
  elements.setupNotice.hidden = isAuthConfigured;
  if (!signedIn) {
    elements.form.reset();
    elements.fieldRows.replaceChildren();
    existingListIds = new Set();
    listIdsLoaded = false;
    loadedList = undefined;
    updateIdPreview();
  }
  updateSaveButton();
}

async function refreshExistingListIds() {
  const lists = await loadLists();
  existingListIds = new Set(lists.map((list) => list.id));
  listIdsLoaded = true;
  updateSaveButton();
  updateIdPreview();
}

function updateFieldOrderButtons() {
  const rows = [...elements.fieldRows.querySelectorAll('.field-row')];
  rows.forEach((row, index) => {
    const buttons = row.querySelectorAll('.field-order-button');
    buttons[0].disabled = index === 0;
    buttons[1].disabled = index === rows.length - 1;
  });
}

function renderEditableList(list) {
  loadedList = list;
  document.title = `Edit ${list.name} — Little Things`;
  elements.pageTitle.textContent = 'Edit list';
  elements.pageCopy.textContent = 'Update the name, description, or fields. Changes to fields do not change existing entries.';
  elements.name.value = list.name;
  elements.description.value = list.description;
  elements.idPreview.textContent = list.id;
  elements.idHelp.textContent = 'This ID is fixed and cannot be changed.';
  elements.fieldListTitle.textContent = 'Fields';
  elements.fieldHelp.textContent = 'Rename or remove fields, or add fields for future entries. Existing field types cannot be changed.';
  elements.fieldRows.replaceChildren(...list.fields.filter((field) => field.id !== 'date-time').map(makeFieldRow));
  elements.defaultField.hidden = false;
  elements.addField.hidden = false;
  elements.saveList.textContent = 'Save changes';
  elements.cancel.href = `./list.html?id=${encodeURIComponent(list.id)}`;
  updateFieldOrderButtons();
  updateSaveButton();
}

async function loadEditableList() {
  const list = await loadList(editingListId);
  renderEditableList(list);
}

function makeFieldRow(field) {
  const row = document.createElement('div');
  row.className = 'field-row';
  row.dataset.fieldId = field?.id || crypto.randomUUID();

  const labelField = document.createElement('label');
  labelField.className = 'field-row-name';
  const labelText = document.createElement('span');
  labelText.textContent = 'Field name';
  const labelInput = document.createElement('input');
  labelInput.name = 'field-name';
  labelInput.maxLength = 80;
  labelInput.placeholder = 'For example, Meal type';
  labelInput.required = true;
  labelInput.value = field?.label || '';
  labelField.append(labelText, labelInput);

  let typeControl;
  if (field) {
    typeControl = document.createElement('span');
    typeControl.className = 'field-order-type';
    typeControl.textContent = fieldTypes.find(([value]) => value === field.type)?.[1] || field.type;
    row.dataset.fieldType = field.type;
  } else {
    const typeField = document.createElement('label');
    typeField.className = 'field-row-type';
    const typeText = document.createElement('span');
    typeText.textContent = 'Type';
    const typeSelect = document.createElement('select');
    typeSelect.name = 'field-type';
    for (const [value, label] of fieldTypes) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      typeSelect.append(option);
    }
    typeField.append(typeText, typeSelect);
    typeControl = typeField;
    row.dataset.fieldType = typeSelect.value;
    typeSelect.addEventListener('change', () => { row.dataset.fieldType = typeSelect.value; });
  }

  const quantityControl = document.createElement('div');
  quantityControl.className = 'field-row-unit';
  quantityControl.hidden = (field?.type || typeControl.querySelector?.('select')?.value) !== 'quantity';

  const measureSelect = document.createElement('select');
  measureSelect.name = 'quantity-measure';
  measureSelect.setAttribute('aria-label', 'Quantity measure');
  const measureLabel = document.createElement('span');
  measureLabel.textContent = 'Measure';
  const measureField = document.createElement('label');
  measureField.append(measureLabel, measureSelect);

  const unitSelect = document.createElement('select');
  unitSelect.name = 'quantity-unit';
  unitSelect.setAttribute('aria-label', 'Preferred quantity unit');
  const unitLabel = document.createElement('span');
  unitLabel.textContent = 'Preferred unit';
  const unitField = document.createElement('label');
  unitField.append(unitLabel, unitSelect);

  function populateUnits(measure, preferredUnit) {
    unitSelect.replaceChildren(...quantityUnits(measure).map(({ abbr, name }) => {
      const option = document.createElement('option');
      option.value = abbr;
      option.textContent = name;
      return option;
    }));
    unitSelect.value = preferredUnit && isQuantityUnit(measure, preferredUnit) ? preferredUnit : unitSelect.value;
  }

  const measures = quantityMeasures();
  measureSelect.replaceChildren(...measures.map((measure) => {
    const option = document.createElement('option');
    option.value = measure;
    option.textContent = measure.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
    return option;
  }));
  if (field?.measure) measureSelect.value = field.measure;
  populateUnits(measureSelect.value, field?.unit);
  measureSelect.addEventListener('change', () => populateUnits(measureSelect.value));
  quantityControl.append(measureField, unitField);

  if (!field) {
    const typeSelect = typeControl.querySelector('select');
    typeSelect.addEventListener('change', () => {
      quantityControl.hidden = typeSelect.value !== 'quantity';
    });
  }

  const remove = document.createElement('button');
  remove.className = 'button button-remove';
  remove.type = 'button';
  remove.textContent = 'Remove';
  remove.setAttribute('aria-label', `Remove ${field?.label || 'field'} field`);
  remove.addEventListener('click', () => row.remove());

  if (editingListId) {
    const actions = document.createElement('div');
    actions.className = 'field-order-controls';
    for (const [direction, glyph, verb] of [
      [-1, '↑', 'up'],
      [1, '↓', 'down'],
    ]) {
      const button = document.createElement('button');
      button.className = 'button button-quiet field-order-button';
      button.type = 'button';
      button.textContent = glyph;
      button.setAttribute('aria-label', `Move ${field?.label || 'field'} ${verb}`);
      button.addEventListener('click', () => {
        const rows = [...elements.fieldRows.querySelectorAll('.field-row')];
        const index = rows.indexOf(row);
        if (direction < 0 && index > 0) {
          elements.fieldRows.insertBefore(row, rows[index - 1]);
        } else if (direction > 0 && index < rows.length - 1) {
          elements.fieldRows.insertBefore(rows[index + 1], row);
        }
        updateFieldOrderButtons();
      });
      actions.append(button);
    }
    row.append(labelField, typeControl, quantityControl, actions, remove);
    updateFieldOrderButtons();
  } else {
    row.append(labelField, typeControl, quantityControl, remove);
  }
  return row;
}

function collectFields() {
  const rows = [...elements.fieldRows.querySelectorAll('.field-row')];
  const fields = [defaultDateTimeField(), ...rows.map((row) => {
    const label = row.querySelector('[name="field-name"]').value.trim();
    const type = row.querySelector('[name="field-type"]').value;
    const field = {
      id: row.dataset.fieldId,
      label,
      type,
      multiple: false,
    };
    if (type === 'quantity') {
      field.measure = row.querySelector('[name="quantity-measure"]').value;
      field.unit = row.querySelector('[name="quantity-unit"]').value;
      if (!isQuantityUnit(field.measure, field.unit)) throw new Error(`${label} needs a valid quantity unit.`);
    }
    return field;
  })];
  const labels = fields.map((field) => field.label.toLowerCase());
  if (new Set(labels).size !== labels.length) throw new Error('Field names must be unique within a list.');
  return fields;
}

function collectEditedFields() {
  if (!loadedList) throw new Error('The list could not be loaded. Return to your lists and try again.');
  const existingFields = new Map(loadedList.fields.map((field) => [field.id, field]));
  const fields = [defaultDateTimeField(), ...[...elements.fieldRows.querySelectorAll('.field-row')].map((row) => {
    const label = row.querySelector('[name="field-name"]').value.trim();
    const existing = existingFields.get(row.dataset.fieldId);
    const field = {
      id: row.dataset.fieldId,
      label,
      type: existing?.type || row.querySelector('[name="field-type"]').value,
      multiple: false,
    };
    if (field.type === 'quantity') {
      field.measure = row.querySelector('[name="quantity-measure"]').value;
      field.unit = row.querySelector('[name="quantity-unit"]').value;
      if (!isQuantityUnit(field.measure, field.unit)) throw new Error(`${label} needs a valid quantity unit.`);
    }
    return field;
  })];
  if (fields.some((field) => !field.label)) throw new Error('Every field needs a name.');
  const labels = fields.map((field) => field.label.toLocaleLowerCase());
  if (new Set(labels).size !== labels.length) throw new Error('Field names must be unique within a list.');
  return fields;
}

async function handleSignIn() {
  try {
    showStatus('Opening Microsoft sign-in…');
    const account = await runBusy('Waiting for Microsoft sign-in…', signIn, { cancelMessage: 'Sign-in cancelled.' });
    setSignedIn(account);
    if (editingListId) {
      await runBusy('Loading your list…', loadEditableList);
      showStatus('You can edit your list now.');
    } else {
      await runBusy('Loading your lists…', refreshExistingListIds);
      showStatus('You can define your list now.');
    }
  } catch (error) {
    showStatus(error.message, true);
  }
}

elements.authButton.addEventListener('click', async () => {
  if (elements.authButton.textContent === 'Sign out') {
    try {
      await runBusy('Signing out…', signOut, { cancelMessage: 'Sign-out cancelled.' });
      setSignedIn(undefined);
      showStatus('You’ve signed out.');
    } catch (error) {
      // MSAL may already have cleared the account, so reload to show the real state.
      if (error.cancelled) window.location.reload();
      else showStatus(error.message, true);
    }
    return;
  }
  await handleSignIn();
});

elements.welcomeSignin.addEventListener('click', handleSignIn);
elements.name.addEventListener('input', updateIdPreview);
elements.addField.addEventListener('click', () => {
  elements.fieldRows.append(makeFieldRow());
  if (editingListId) updateFieldOrderButtons();
});

async function saveList() {
  elements.saveList.disabled = true;
  try {
    if (editingListId) {
      if (!loadedList) throw new Error('The list could not be loaded. Return to your lists and try again.');
      showStatus('Saving your list changes to OneDrive…');
      const updatedList = await updateList(editingListId, {
        name: elements.name.value.trim(),
        description: elements.description.value.trim(),
        fields: collectEditedFields(),
      });
      navigate(`./list.html?id=${encodeURIComponent(updatedList.id)}`);
      return;
    }

    showStatus('Creating your list in OneDrive…');
    await refreshExistingListIds();
    const now = new Date().toISOString();
    const list = {
      id: makeListId(elements.name.value.trim()),
      name: elements.name.value.trim(),
      description: elements.description.value.trim(),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      fields: collectFields(),
    };
    await createList(list);
    navigate('./');
  } catch (error) {
    if (!editingListId && error.status === 409) {
      try {
        await refreshExistingListIds();
        showStatus('That list ID was just taken. The ID preview has been updated; try creating the list again.', true);
      } catch (refreshError) {
        showStatus(`Could not check for a list ID conflict. ${refreshError.message}`, true);
      }
    } else {
      const action = editingListId ? 'save your list changes' : 'create the list';
      showStatus(`Could not ${action}. ${error.message}`, true);
    }
  } finally {
    updateSaveButton();
  }
}

elements.form.addEventListener('submit', (event) => {
  event.preventDefault();
  runBusy(editingListId ? 'Saving your list changes…' : 'Creating your list…', saveList);
});

async function initializePage() {
  let account;
  try {
    account = await initializeAuth();
  } catch (error) {
    setSignedIn(undefined);
    showStatus(`Microsoft sign-in could not initialize. ${error.message}`, true);
    return;
  }

  setSignedIn(account);
  if (account) {
    try {
      if (editingListId) {
        await loadEditableList();
      } else {
        await refreshExistingListIds();
      }
    } catch (error) {
      const action = editingListId ? 'load this list' : 'load your existing lists';
      showStatus(`Could not ${action}. ${error.message}`, true);
    }
  }
}

elements.addField.hidden = Boolean(editingListId);
updateSaveButton();
runBusy('Loading…', initializePage);
