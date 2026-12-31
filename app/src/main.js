import './style.css';
import './brand.js';
import { initializeAuth, isAuthConfigured, signIn, signOut } from './auth.js';
import { loadLists } from './storage.js';
import { navigate, runBusy } from './busy.js';

const elements = {
  authButton: document.querySelector('#auth-button'),
  welcomeSignin: document.querySelector('#welcome-signin'),
  accountLabel: document.querySelector('#account-label'),
  setupNotice: document.querySelector('#setup-notice'),
  signedOutPanel: document.querySelector('#signed-out-panel'),
  workspace: document.querySelector('#workspace'),
  addList: document.querySelector('#add-list'),
  emptyAddList: document.querySelector('#empty-add-list'),
  loadingState: document.querySelector('#loading-state'),
  emptyState: document.querySelector('#empty-state'),
  listsGrid: document.querySelector('#lists-grid'),
  status: document.querySelector('#status-message'),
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
  elements.workspace.hidden = !signedIn;
  elements.setupNotice.hidden = isAuthConfigured;
  if (!signedIn) {
    elements.loadingState.hidden = true;
    elements.emptyState.hidden = true;
    elements.listsGrid.replaceChildren();
  }
}

function makeListTile(list) {
  const tile = document.createElement('article');
  tile.className = 'list-tile';

  const mark = document.createElement('span');
  mark.className = 'tile-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = list.name.trim().charAt(0).toUpperCase() || 'L';

  const addEntry = document.createElement('button');
  addEntry.className = 'tile-add-entry';
  addEntry.type = 'button';
  addEntry.textContent = '＋';
  addEntry.setAttribute('aria-label', `Add an entry to ${list.name}`);
  addEntry.title = `Add an entry to ${list.name}`;
  addEntry.addEventListener('click', () => {
    navigate(`./entry.html?listId=${encodeURIComponent(list.id)}`);
  });

  const top = document.createElement('div');
  top.className = 'tile-top';
  top.append(mark, addEntry);

  const openList = document.createElement('a');
  openList.className = 'tile-open';
  openList.href = `./list.html?id=${encodeURIComponent(list.id)}`;
  const name = document.createElement('h2');
  name.textContent = list.name;
  const description = document.createElement('p');
  description.textContent = list.description || 'No description yet.';
  const fieldCount = document.createElement('span');
  fieldCount.className = 'tile-meta';
  fieldCount.textContent = `${list.fields.length} ${list.fields.length === 1 ? 'field' : 'fields'}`;

  openList.append(name, description, fieldCount);
  tile.append(top, openList);
  return tile;
}

async function refreshLists() {
  elements.loadingState.hidden = false;
  elements.emptyState.hidden = true;
  elements.listsGrid.replaceChildren();

  try {
    const lists = await loadLists();
    elements.emptyState.hidden = lists.length > 0;
    elements.listsGrid.replaceChildren(...lists.map(makeListTile));
  } finally {
    elements.loadingState.hidden = true;
  }
}

async function handleSignIn() {
  try {
    showStatus('Opening Microsoft sign-in…');
    const account = await runBusy('Waiting for Microsoft sign-in…', signIn, { cancelMessage: 'Sign-in cancelled.' });
    setSignedIn(account);
    await runBusy('Loading your lists…', refreshLists);
    showStatus('Your private space is ready.');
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
elements.addList.addEventListener('click', () => navigate('./settings.html'));
elements.emptyAddList.addEventListener('click', () => navigate('./settings.html'));

async function initializeApp() {
  let account;
  try {
    account = await initializeAuth();
  } catch (error) {
    setSignedIn(undefined);
    elements.loadingState.hidden = true;
    showStatus(`Microsoft sign-in could not initialize. ${error.message}`, true);
    return;
  }

  setSignedIn(account);
  if (!account) {
    elements.loadingState.hidden = true;
    return;
  }
  try {
    await refreshLists();
  } catch (error) {
    showStatus(`Could not load your lists. ${error.message}`, true);
  }
}

runBusy('Loading your lists…', initializeApp);
