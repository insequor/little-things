import './style.css';
import { initializeAuth, isAuthConfigured, signIn, signOut } from './auth.js';
import { getImageUrl, loadEntries, saveEntries, uploadImage } from './storage.js';

const elements = {
  authButton: document.querySelector('#auth-button'),
  welcomeSignin: document.querySelector('#welcome-signin'),
  accountLabel: document.querySelector('#account-label'),
  setupNotice: document.querySelector('#setup-notice'),
  signedOutPanel: document.querySelector('#signed-out-panel'),
  workspace: document.querySelector('#workspace'),
  form: document.querySelector('#entry-form'),
  title: document.querySelector('#entry-title'),
  notes: document.querySelector('#entry-notes'),
  image: document.querySelector('#entry-image'),
  fileName: document.querySelector('#file-name'),
  openCamera: document.querySelector('#open-camera'),
  cameraDialog: document.querySelector('#camera-dialog'),
  closeCamera: document.querySelector('#close-camera'),
  cameraPreview: document.querySelector('#camera-preview'),
  cameraStatus: document.querySelector('#camera-status'),
  capturePhoto: document.querySelector('#capture-photo'),
  choosePhoto: document.querySelector('#choose-photo'),
  addEntry: document.querySelector('#add-entry'),
  entryCount: document.querySelector('#entry-count'),
  emptyState: document.querySelector('#empty-state'),
  entriesList: document.querySelector('#entries-list'),
  status: document.querySelector('#status-message'),
};

let entries = [];
let selectedPhoto;
let cameraStream;
let cameraRequestId = 0;

function showStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('is-error', isError);
}

function stopCamera() {
  cameraRequestId += 1;
  if (cameraStream) {
    for (const track of cameraStream.getTracks()) track.stop();
    cameraStream = undefined;
  }
  elements.cameraPreview.pause();
  elements.cameraPreview.srcObject = null;
  elements.capturePhoto.disabled = true;
}

function cameraErrorMessage(error) {
  if (!window.isSecureContext) {
    return 'Camera access needs a secure HTTPS page (or localhost). Choose a photo from your device instead.';
  }
  if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
    return 'Camera permission was denied or dismissed. Allow camera access in this site’s browser settings, or choose a photo instead.';
  }
  if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
    return 'No camera was found on this device. Choose a photo from Photos or files instead.';
  }
  if (error.name === 'SecurityError') {
    return 'This page cannot access the camera. Open it over HTTPS and allow camera access, or choose a photo instead.';
  }
  if (error.name === 'NotReadableError' || error.name === 'AbortError') {
    return 'The camera is busy or unavailable. Close other apps using it, or choose a photo instead.';
  }
  return 'The camera could not be started. Check browser camera permissions, or choose a photo instead.';
}

function updateCameraPreviewState() {
  if (!cameraStream || !elements.cameraPreview.videoWidth) return;
  elements.capturePhoto.disabled = false;
  elements.cameraStatus.textContent = 'Camera ready. Frame your meal, then take a photo.';
}

async function openCamera() {
  if (elements.cameraDialog.open) return;
  elements.cameraDialog.showModal();
  elements.capturePhoto.disabled = true;

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    elements.cameraStatus.textContent = cameraErrorMessage(new Error('Camera API unavailable'));
    return;
  }

  const requestId = ++cameraRequestId;
  elements.cameraStatus.textContent = 'Requesting camera permission…';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    });
    if (requestId !== cameraRequestId || !elements.cameraDialog.open) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    cameraStream = stream;
    elements.cameraPreview.srcObject = stream;
    await elements.cameraPreview.play();
    if (requestId === cameraRequestId) updateCameraPreviewState();
  } catch (error) {
    if (requestId !== cameraRequestId || !elements.cameraDialog.open) return;
    stopCamera();
    elements.cameraStatus.textContent = cameraErrorMessage(error);
  }
}

async function capturePhoto() {
  const video = elements.cameraPreview;
  if (!cameraStream || !video.videoWidth || !video.videoHeight) return;

  elements.capturePhoto.disabled = true;
  elements.cameraStatus.textContent = 'Capturing photo…';
  try {
    const maxDimension = 2048;
    const scale = Math.min(1, maxDimension / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('The camera photo could not be created.');

    selectedPhoto = new File([blob], `meal-photo-${Date.now()}.jpg`, {
      type: blob.type || 'image/jpeg',
      lastModified: Date.now(),
    });
    elements.image.value = '';
    elements.fileName.textContent = selectedPhoto.name;
    stopCamera();
    elements.cameraDialog.close();
    showStatus('Photo captured and ready to upload with your note.');
  } catch (error) {
    elements.cameraStatus.textContent = `${error.message} You can still choose a photo instead.`;
    elements.capturePhoto.disabled = !cameraStream;
  }
}

function setSignedIn(account) {
  const signedIn = Boolean(account);
  elements.accountLabel.textContent = signedIn ? account.name || account.username : 'Not signed in';
  elements.authButton.textContent = signedIn ? 'Sign out' : 'Sign in';
  elements.authButton.hidden = !isAuthConfigured;
  elements.signedOutPanel.hidden = signedIn;
  elements.workspace.hidden = !signedIn;
  elements.setupNotice.hidden = isAuthConfigured;
}

function makeEntryCard(entry) {
  const card = document.createElement('article');
  card.className = 'entry-card';

  const content = document.createElement('div');
  content.className = 'entry-content';
  const title = document.createElement('h3');
  title.textContent = entry.title;
  content.append(title);

  if (entry.notes) {
    const notes = document.createElement('p');
    notes.className = 'entry-notes';
    notes.textContent = entry.notes;
    content.append(notes);
  }

  const meta = document.createElement('p');
  meta.className = 'entry-meta';
  meta.textContent = new Date(entry.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' });
  content.append(meta);
  card.append(content);

  if (entry.image?.id) {
    const image = document.createElement('img');
    image.className = 'entry-image';
    image.alt = entry.image.name || 'Uploaded image';
    image.loading = 'lazy';
    image.dataset.driveItemId = entry.image.id;
    card.append(image);
  }

  const remove = document.createElement('button');
  remove.className = 'button button-remove';
  remove.type = 'button';
  remove.textContent = 'Remove';
  remove.setAttribute('aria-label', `Remove ${entry.title}`);
  remove.addEventListener('click', () => removeEntry(entry.id));
  card.append(remove);
  return card;
}

async function renderEntries() {
  elements.entriesList.replaceChildren(...entries.map(makeEntryCard));
  elements.emptyState.hidden = entries.length > 0;
  elements.entryCount.textContent = `${entries.length} ${entries.length === 1 ? 'note' : 'notes'}`;

  const images = elements.entriesList.querySelectorAll('img[data-drive-item-id]');
  for (const image of images) {
    try {
      const url = await getImageUrl(image.dataset.driveItemId);
      image.src = url;
    } catch {
      image.alt = 'Image preview unavailable';
      image.classList.add('image-unavailable');
    }
  }
}

async function refreshEntries() {
  entries = await loadEntries();
  await renderEntries();
}

async function handleSignIn() {
  try {
    showStatus('Opening Microsoft sign-in…');
    const account = await signIn();
    setSignedIn(account);
    await refreshEntries();
    showStatus('You’re signed in. Your private space is ready.');
  } catch (error) {
    showStatus(error.message, true);
  }
}

async function removeEntry(id) {
  const previousEntries = entries;
  entries = entries.filter((entry) => entry.id !== id);
  try {
    await saveEntries(entries);
    await renderEntries();
    showStatus('Note removed.');
  } catch (error) {
    entries = previousEntries;
    await renderEntries();
    showStatus(`Could not remove the note. ${error.message}`, true);
  }
}

elements.authButton.addEventListener('click', async () => {
  if (elements.authButton.textContent === 'Sign out') {
    try {
      await signOut();
      entries = [];
      setSignedIn(undefined);
      await renderEntries();
      showStatus('You’ve signed out.');
    } catch (error) {
      showStatus(error.message, true);
    }
    return;
  }
  await handleSignIn();
});

elements.welcomeSignin.addEventListener('click', handleSignIn);

elements.image.addEventListener('change', () => {
  const file = elements.image.files[0];
  if (file) {
    selectedPhoto = file;
    elements.fileName.textContent = file.name;
  }
});

elements.openCamera.addEventListener('click', openCamera);
elements.closeCamera.addEventListener('click', () => elements.cameraDialog.close());
elements.cameraDialog.addEventListener('close', stopCamera);
elements.cameraPreview.addEventListener('canplay', updateCameraPreviewState);
elements.capturePhoto.addEventListener('click', capturePhoto);
elements.choosePhoto.addEventListener('click', () => {
  stopCamera();
  elements.cameraDialog.close();
  elements.image.click();
});

elements.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = elements.title.value.trim();
  if (!title) return;

  elements.addEntry.disabled = true;
  showStatus('Saving your note…');
  try {
    const image = selectedPhoto ? await uploadImage(selectedPhoto) : undefined;
    const newEntry = {
      id: crypto.randomUUID(),
      title,
      notes: elements.notes.value.trim(),
      createdAt: new Date().toISOString(),
      ...(image ? { image } : {}),
    };
    const updatedEntries = [newEntry, ...entries];
    await saveEntries(updatedEntries);
    entries = updatedEntries;
    elements.form.reset();
    selectedPhoto = undefined;
    elements.fileName.textContent = 'No image selected';
    await renderEntries();
    showStatus('Saved to your OneDrive app folder.');
  } catch (error) {
    showStatus(`Could not save your note. ${error.message}`, true);
  } finally {
    elements.addEntry.disabled = false;
  }
});

async function initializeApp() {
  try {
    const account = await initializeAuth();
    setSignedIn(account);
    if (account) {
      await refreshEntries();
      showStatus('Welcome back. Your private space is ready.');
    }
  } catch (error) {
    setSignedIn(undefined);
    showStatus(`Microsoft sign-in could not initialize. ${error.message}`, true);
  }
}

initializeApp();