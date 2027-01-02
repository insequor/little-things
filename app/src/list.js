import './style.css';
import './brand.js';
import { initializeAuth, isAuthConfigured, signIn, signOut } from './auth.js';
import { getAttachmentUrl, loadEntries, loadList, updateEntry } from './storage.js';
import { dateTimeFieldId, localDateTimeInput } from './entry-date.js';
import { navigate, runBusy } from './busy.js';

const elements = {
  authButton: document.querySelector('#auth-button'),
  welcomeSignin: document.querySelector('#welcome-signin'),
  accountLabel: document.querySelector('#account-label'),
  setupNotice: document.querySelector('#setup-notice'),
  signedOutPanel: document.querySelector('#signed-out-panel'),
  listPanel: document.querySelector('#list-panel'),
  title: document.querySelector('#list-title'),
  description: document.querySelector('#list-description'),
  fieldSummary: document.querySelector('#list-field-summary'),
  addEntry: document.querySelector('#add-entry'),
  editList: document.querySelector('#edit-list'),
  entriesEmpty: document.querySelector('#entries-empty'),
  entriesList: document.querySelector('#entries-list'),
  status: document.querySelector('#status-message'),
};

let activeList;

const typeLabels = {
  text: 'Text',
  number: 'Number',
  'date-time': 'Date / time',
  duration: 'Duration',
  boolean: 'Yes / no',
  photo: 'Photo',
  audio: 'Audio',
};

function showStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('is-error', isError);
}

function setSignedIn(account) {
  const signedIn = Boolean(account);
  elements.accountLabel.textContent = signedIn ? account.name || account.username : 'Not signed in';
  elements.authButton.textContent = signedIn ? 'Sign out' : 'Sign in';
  elements.authButton.hidden = !isAuthConfigured;
  elements.signedOutPanel.hidden = signedIn;
  elements.listPanel.hidden = !signedIn;
  elements.setupNotice.hidden = isAuthConfigured;
  if (!signedIn) {
    elements.title.textContent = '';
    elements.description.textContent = '';
    elements.fieldSummary.replaceChildren();
    elements.entriesEmpty.hidden = true;
    elements.entriesList.replaceChildren();
    activeList = undefined;
  }
}

function renderList(list) {
  activeList = list;
  document.title = `${list.name} — Little Things`;
  elements.title.textContent = list.name;
  elements.description.textContent = list.description;
  elements.editList.href = `./settings.html?id=${encodeURIComponent(list.id)}`;
  const fields = list.fields.map((field) => {
    const item = document.createElement('div');
    item.className = 'field-chip';
    const name = document.createElement('strong');
    name.textContent = field.label;
    const type = document.createElement('span');
    type.textContent = typeLabels[field.type] || field.type;
    item.append(name, type);
    return item;
  });
  elements.fieldSummary.replaceChildren(...fields);
  if (fields.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted-copy';
    empty.textContent = 'This list has no fields yet.';
    elements.fieldSummary.replaceChildren(empty);
  }
}

function formatValue(field, value) {
  if (field.type === 'boolean') return value ? 'Yes' : 'No';
  if (field.type === 'date-time') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
  }
  if (field.type === 'duration') return typeof value === 'string' ? value : String(value);
  return String(value);
}

function makeEntryEditField(field, value, hasValue) {
  const wrapper = document.createElement('div');
  wrapper.className = 'entry-field';
  const label = document.createElement('label');
  const input = document.createElement(field.type === 'text' ? 'textarea' : 'input');
  input.id = `edit-entry-${field.id}`;
  label.htmlFor = input.id;
  label.textContent = field.label;
  let clear;

  if (field.type === 'text') {
    input.rows = 2;
    input.maxLength = 4000;
    input.value = hasValue ? String(value) : '';
  } else if (field.type === 'number') {
    input.type = 'number';
    input.step = 'any';
    input.value = hasValue ? String(value) : '';
  } else if (field.type === 'date-time') {
    input.type = 'datetime-local';
    input.step = '0.001';
    input.required = field.id === dateTimeFieldId;
    input.value = hasValue ? localDateTimeInput(new Date(value)) : '';
  } else if (field.type === 'duration') {
    input.type = 'text';
    input.placeholder = 'HH:MM:SS.mmm';
    input.value = hasValue ? String(value) : '';
  } else if (field.type === 'boolean') {
    const select = document.createElement('select');
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose yes or no';
    const yes = document.createElement('option');
    yes.value = 'true';
    yes.textContent = 'Yes';
    const no = document.createElement('option');
    no.value = 'false';
    no.textContent = 'No';
    select.append(placeholder, yes, no);
    select.value = hasValue ? String(value) : '';
    label.htmlFor = select.id = `edit-entry-${field.id}`;
    wrapper.append(label, select);
    if (!hasValue) {
      const help = document.createElement('p');
      help.className = 'entry-field-help entry-field-missing';
      help.textContent = 'No value is saved for this field. Choose a value to add it to this entry.';
      wrapper.append(help);
    }
    return { wrapper, input: select };
  } else if (field.type === 'photo' || field.type === 'audio') {
    input.type = 'file';
    input.accept = field.type === 'photo' ? 'image/*' : 'audio/*';
    wrapper.append(label, input);
    if (hasValue) {
      clear = document.createElement('input');
      clear.type = 'checkbox';
      clear.className = 'entry-clear-value';
      const clearLabel = document.createElement('label');
      clearLabel.className = 'entry-clear-label';
      clearLabel.append(clear, document.createTextNode('Remove this attachment'));
      wrapper.append(clearLabel);
    }
    const help = document.createElement('p');
    help.className = 'entry-field-help';
    help.textContent = hasValue
      ? 'Choose a replacement or leave the file picker empty to keep the current attachment.'
      : 'No value is saved for this field. Choose a file to add an attachment.';
    wrapper.append(help);
    return { wrapper, input, clear };
  } else {
    throw new Error(`The field type "${field.type}" cannot be edited.`);
  }

  wrapper.append(label, input);
  if (!hasValue) {
    const help = document.createElement('p');
    help.className = 'entry-field-help entry-field-missing';
    help.textContent = 'No value is saved for this field. Provide one to add it to this entry.';
    wrapper.append(help);
  }
  return { wrapper, input };
}

async function makeEntryCard(entry, list) {
  const card = document.createElement('article');
  card.className = 'entry-card';

  const header = document.createElement('header');
  header.className = 'entry-card-header';
  const title = document.createElement('h2');
  title.textContent = 'Entry';
  const created = document.createElement('time');
  const createdDate = new Date(entry.createdAt);
  created.dateTime = entry.createdAt;
  created.textContent = Number.isNaN(createdDate.getTime())
    ? entry.createdAt
    : createdDate.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  header.append(title, created);
  card.append(header);

  let hasValues = false;
  let attachmentError = false;
  for (const field of list.fields) {
    const hasValue = Object.prototype.hasOwnProperty.call(entry.values, field.id);
    const item = document.createElement('div');
    item.className = hasValue ? 'entry-value' : 'entry-value entry-value-missing';
    const label = document.createElement('strong');
    label.textContent = field.label;
    item.append(label);
    if (!hasValue) {
      const missing = document.createElement('p');
      missing.className = 'entry-value-text entry-missing-copy';
      missing.textContent = 'No value was saved. This field may have been added after the entry was created.';
      item.append(missing);
      card.append(item);
      continue;
    }
    hasValues = true;
    const value = entry.values[field.id];

    if (field.type === 'photo' || field.type === 'audio') {
      try {
        const url = await getAttachmentUrl(value.id);
        if (field.type === 'photo') {
          const image = document.createElement('img');
          image.className = 'entry-photo';
          image.alt = field.label;
          image.loading = 'lazy';
          image.src = url;
          item.append(image);
        } else {
          const audio = document.createElement('audio');
          audio.className = 'entry-audio';
          audio.controls = true;
          audio.preload = 'metadata';
          audio.src = url;
          item.append(audio);
        }
      } catch (error) {
        attachmentError = true;
        const unavailable = document.createElement('p');
        unavailable.className = 'attachment-unavailable';
        unavailable.textContent = `Preview unavailable. ${error.message}`;
        item.append(unavailable);
      }
    } else {
      const text = document.createElement('p');
      text.className = 'entry-value-text';
      text.textContent = formatValue(field, value);
      item.append(text);
    }
    card.append(item);
  }

  const listedFieldIds = new Set(list.fields.map((field) => field.id));
  for (const [fieldId, value] of Object.entries(entry.values)) {
    if (listedFieldIds.has(fieldId)) continue;
    const item = document.createElement('div');
    item.className = 'entry-value entry-value-retired';
    const label = document.createElement('strong');
    label.textContent = 'Removed field';
    const details = document.createElement('div');
    details.className = 'entry-retired-copy';
    const id = document.createElement('small');
    id.className = 'entry-retired-field-id';
    id.textContent = fieldId;
    const text = document.createElement('p');
    text.className = 'entry-value-text';
    if (value && typeof value === 'object') {
      text.textContent = typeof value.id === 'string'
        ? 'A saved attachment remains for this removed field.'
        : 'A saved structured value remains for this removed field.';
    } else {
      const displayValue = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value);
      text.textContent = `Saved value: ${displayValue}`;
    }
    details.append(id, text);
    item.append(label, details);
    card.append(item);
  }

  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'button button-quiet';
  edit.textContent = 'Edit entry';
  const form = document.createElement('form');
  form.className = 'entry-edit-form';
  form.hidden = true;
  const controls = new Map();
  for (const field of list.fields) {
    const hasValue = Object.prototype.hasOwnProperty.call(entry.values, field.id);
    const control = makeEntryEditField(field, entry.values[field.id], hasValue);
    controls.set(field.id, { ...control, field, hasValue });
    form.append(control.wrapper);
  }

  for (const fieldId of Object.keys(entry.values).filter((id) => !listedFieldIds.has(id))) {
    const label = document.createElement('label');
    const remove = document.createElement('input');
    remove.type = 'checkbox';
    remove.dataset.removedFieldId = fieldId;
    label.className = 'entry-clear-label';
    label.append(remove, document.createTextNode(`Remove this retired field value (${fieldId})`));
    form.append(label);
  }

  const actions = document.createElement('div');
  actions.className = 'entry-edit-actions';
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = 'button button-primary';
  save.textContent = 'Save entry';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'button button-quiet';
  cancel.textContent = 'Cancel';
  actions.append(save, cancel);
  form.append(actions);
  edit.addEventListener('click', () => {
    form.hidden = false;
    edit.hidden = true;
  });
  cancel.addEventListener('click', async () => {
    await refreshList();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    save.disabled = true;
    cancel.disabled = true;
    try {
      const values = {};
      const files = {};
      for (const [fieldId, control] of controls) {
        const { field, input, clear, hasValue } = control;
        if (field.type === 'photo' || field.type === 'audio') {
          if (input.files[0]) {
            values[fieldId] = true;
            files[fieldId] = input.files[0];
          } else if (hasValue && !clear.checked) {
            values[fieldId] = entry.values[fieldId];
          }
          continue;
        }
        if (!input.value.trim()) continue;
        if (field.type === 'number') {
          const number = Number(input.value);
          if (!Number.isFinite(number)) throw new Error(`${field.label} must be a valid number.`);
          values[fieldId] = number;
        } else if (field.type === 'date-time') {
          const date = new Date(input.value);
          if (Number.isNaN(date.getTime())) throw new Error(`${field.label} must be a valid date and time.`);
          values[fieldId] = date.toISOString();
        } else if (field.type === 'boolean') {
          values[fieldId] = input.value === 'true';
        } else {
          values[fieldId] = input.value.trim();
        }
      }
      const removedFieldIds = [...form.querySelectorAll('[data-removed-field-id]:checked')]
        .map((input) => input.dataset.removedFieldId);
      await runBusy('Saving entry…', async () => {
        await updateEntry(list, entry, values, files, removedFieldIds);
        showStatus('Entry saved.');
        await refreshList();
      });
    } catch (error) {
      showStatus(`Could not update entry. ${error.message}`, true);
      save.disabled = false;
      cancel.disabled = false;
    }
  });
  card.append(edit, form);

  if (!hasValues) {
    const empty = document.createElement('p');
    empty.className = 'entry-value-text';
    empty.textContent = 'Timestamp-only entry.';
    card.append(empty);
  }
  return { card, attachmentError };
}

async function renderEntries(list, entries) {
  elements.entriesList.replaceChildren();
  elements.entriesEmpty.hidden = entries.length > 0;
  let attachmentError = false;
  const cards = [];
  for (const entry of entries) {
    const rendered = await makeEntryCard(entry, list);
    cards.push(rendered.card);
    attachmentError ||= rendered.attachmentError;
  }
  elements.entriesList.replaceChildren(...cards);
  if (attachmentError) showStatus('One or more attachment previews could not be loaded.', true);
}

async function handleSignIn() {
  try {
    showStatus('Opening Microsoft sign-in…');
    const account = await runBusy('Waiting for Microsoft sign-in…', signIn, { cancelMessage: 'Sign-in cancelled.' });
    setSignedIn(account);
    await runBusy('Loading your list…', refreshList);
  } catch (error) {
    showStatus(error.message, true);
  }
}

async function refreshList() {
  const id = new URLSearchParams(window.location.search).get('id');
  try {
    const list = await loadList(id);
    renderList(list);
    await renderEntries(list, await loadEntries(list));
  } catch (error) {
    showStatus(error.message, true);
  }
}

elements.authButton.addEventListener('click', async () => {
  if (elements.authButton.textContent === 'Sign out') {
    try {
      await runBusy('Signing out…', signOut, { cancelMessage: 'Sign-out cancelled.' });
      setSignedIn(undefined);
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
elements.addEntry.addEventListener('click', () => {
  if (!activeList) return;
  navigate(`./entry.html?listId=${encodeURIComponent(activeList.id)}`);
});

async function initializePage() {
  try {
    const account = await initializeAuth();
    setSignedIn(account);
    if (account) await refreshList();
  } catch (error) {
    setSignedIn(undefined);
    showStatus(`Microsoft sign-in could not initialize. ${error.message}`, true);
  }
}

runBusy('Loading your list…', initializePage);
