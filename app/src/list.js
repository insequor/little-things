import './style.css';
import './brand.js';
import { initializeAuth, isAuthConfigured, signIn, signOut } from './auth.js';
import { getAttachmentUrl, loadEntries, loadList } from './storage.js';
import { navigate, runBusy } from './busy.js';
import { formatQuantity } from './quantity.js';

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
  quantity: 'Quantity',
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
    type.textContent = field.type === 'quantity'
      ? `Quantity · ${field.measure} · ${field.unit}`
      : (typeLabels[field.type] || field.type);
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
  if (field.type === 'quantity') return formatQuantity(value);
  if (field.type === 'date-time') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
  }
  if (field.type === 'duration') return typeof value === 'string' ? value : String(value);
  return String(value);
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

  const edit = document.createElement('a');
  edit.className = 'button button-quiet';
  edit.textContent = 'Edit entry';
  edit.href = `./entry.html?listId=${encodeURIComponent(list.id)}&entryId=${encodeURIComponent(entry.id)}`;
  card.append(edit);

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
