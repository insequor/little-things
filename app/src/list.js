import './style.css';
import './brand.js';
import { initializeAuth, isAuthConfigured, signIn, signOut } from './auth.js';
import { getAttachmentUrl, loadEntries, loadList, updateEntryDateTime } from './storage.js';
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
    const unit = field.type === 'duration' && field.unit ? ` (${field.unit})` : '';
    type.textContent = `${typeLabels[field.type] || field.type}${unit}`;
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
  if (field.type === 'duration') return `${value} ${field.unit || 'minutes'}`;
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
    if (!Object.prototype.hasOwnProperty.call(entry.values, field.id)) continue;
    hasValues = true;
    const value = entry.values[field.id];
    const item = document.createElement('div');
    item.className = 'entry-value';
    const label = document.createElement('strong');
    label.textContent = field.label;
    item.append(label);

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

  if (Object.prototype.hasOwnProperty.call(entry.values, dateTimeFieldId)) {
    const form = document.createElement('form');
    form.className = 'entry-date-editor';
    form.hidden = true;
    const label = document.createElement('label');
    label.textContent = 'date-time';
    const input = document.createElement('input');
    input.type = 'datetime-local';
    input.step = '0.001';
    input.required = true;
    input.value = localDateTimeInput(new Date(entry.values[dateTimeFieldId]));
    const originalInputValue = input.value;
    label.append(input);
    const save = document.createElement('button');
    save.type = 'submit';
    save.className = 'button button-primary';
    save.textContent = 'Save date-time';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'button button-quiet';
    cancel.textContent = 'Cancel';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'button button-quiet';
    edit.textContent = 'Edit date-time';
    edit.addEventListener('click', () => {
      form.hidden = false;
      edit.hidden = true;
      input.focus();
    });
    cancel.addEventListener('click', () => {
      form.hidden = true;
      edit.hidden = false;
      input.value = localDateTimeInput(new Date(entry.values[dateTimeFieldId]));
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      save.disabled = true;
      cancel.disabled = true;
      try {
        const date = new Date(input.value);
        if (Number.isNaN(date.getTime())) throw new Error('Enter a valid date and time.');
        const value = input.value === originalInputValue ? entry.values[dateTimeFieldId] : date.toISOString();
        await runBusy('Saving date-time…', async () => {
          await updateEntryDateTime(list, entry, value);
          showStatus('Date-time saved.');
          await refreshList();
        });
      } catch (error) {
        showStatus(`Could not update date-time. ${error.message}`, true);
        save.disabled = false;
        cancel.disabled = false;
      }
    });
    form.append(label, save, cancel);
    card.append(edit, form);
  }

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
