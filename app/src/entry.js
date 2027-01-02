import './style.css';
import './brand.js';
import { formatDurationParts } from './duration.js';
import { initializeAuth, isAuthConfigured, signIn, signOut } from './auth.js';
import { createEntry, getAttachmentUrl, loadEntries, loadList, updateEntry } from './storage.js';
import { dateTimeFieldId, localDateTimeInput } from './entry-date.js';
import { navigate, runBusy } from './busy.js';
import { quantityUnits } from './quantity.js';

const maxPhotoBytes = 4 * 1024 * 1024;
const maxAudioBytes = 25 * 1024 * 1024;
const audioExtensions = {
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
};
const elements = {
  authButton: document.querySelector('#auth-button'),
  welcomeSignin: document.querySelector('#welcome-signin'),
  welcomeTitle: document.querySelector('#welcome-title'),
  accountLabel: document.querySelector('#account-label'),
  setupNotice: document.querySelector('#setup-notice'),
  signedOutPanel: document.querySelector('#signed-out-panel'),
  entryPanel: document.querySelector('#entry-panel'),
  mode: document.querySelector('#entry-mode'),
  title: document.querySelector('#page-title'),
  description: document.querySelector('#entry-list-description'),
  back: document.querySelector('#back-to-list'),
  cancel: document.querySelector('#cancel-entry'),
  form: document.querySelector('#entry-form'),
  fields: document.querySelector('#entry-fields'),
  retiredFields: document.querySelector('#retired-fields'),
  timestampOnlyNote: document.querySelector('#timestamp-only-note'),
  saveEntry: document.querySelector('#save-entry'),
  status: document.querySelector('#status-message'),
  photoDialog: document.querySelector('#photo-dialog'),
  closePhotoDialog: document.querySelector('#close-photo-dialog'),
  photoVideo: document.querySelector('#photo-camera-preview'),
  photoCameraStatus: document.querySelector('#photo-camera-status'),
  capturePhoto: document.querySelector('#capture-photo'),
  choosePhotoFromDialog: document.querySelector('#choose-photo-from-dialog'),
};

let activeList;
let activeEntry;
let cameraStream;
let cameraRequestId = 0;
let activeCameraFieldId;
let recordingState;
const fieldMedia = new Map();
const selectedFiles = new Map();
const previewUrls = new Map();
const entryId = new URLSearchParams(window.location.search).get('entryId');

elements.welcomeTitle.textContent = entryId ? 'Sign in to edit this entry.' : 'Sign in to add an entry.';

function showStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('is-error', isError);
}

function listUrl(id) {
  return `./list.html?id=${encodeURIComponent(id)}`;
}

function setFieldStatus(fieldId, message, isError = false) {
  const controls = fieldMedia.get(fieldId);
  if (!controls) return;
  controls.status.textContent = message;
  controls.status.classList.toggle('is-error', isError);
}

function revokePreview(fieldId) {
  const url = previewUrls.get(fieldId);
  if (url) URL.revokeObjectURL(url);
  previewUrls.delete(fieldId);
  const controls = fieldMedia.get(fieldId);
  if (controls?.audioPreview) {
    controls.audioPreview.pause();
    controls.audioPreview.removeAttribute('src');
    controls.audioPreview.load();
    controls.audioPreview.hidden = true;
  }
  if (controls?.photoPreview) {
    controls.photoPreview.removeAttribute('src');
    controls.photoPreview.hidden = true;
  }
}

function clearSelectedFile(fieldId) {
  selectedFiles.delete(fieldId);
  revokePreview(fieldId);
  const controls = fieldMedia.get(fieldId);
  if (!controls) return;
  controls.fileInput.value = '';
  controls.clearButton.disabled = true;
  setFieldStatus(fieldId, '');
}

function setSelectedFile(fieldId, file) {
  const controls = fieldMedia.get(fieldId);
  if (!controls) throw new Error('The media field is no longer available.');
  const field = controls.field;
  const error = !file.size
    ? 'The selected file is empty.'
    : field.type === 'photo' && !file.type.startsWith('image/')
      ? 'Choose an image file.'
      : field.type === 'photo' && file.size > maxPhotoBytes
        ? 'Choose an image smaller than 4 MB.'
        : field.type === 'audio' && !file.type.startsWith('audio/')
          ? 'Choose an audio file.'
          : field.type === 'audio' && file.size > maxAudioBytes
            ? 'Choose an audio file no larger than 25 MB.'
            : '';

  if (error) {
    clearSelectedFile(fieldId);
    setFieldStatus(fieldId, error, true);
    return false;
  }

  revokePreview(fieldId);
  selectedFiles.set(fieldId, file);
  if (controls.removeExisting) controls.removeExisting.checked = false;
  controls.clearButton.disabled = false;
  if (field.type === 'audio') {
    const url = URL.createObjectURL(file);
    previewUrls.set(fieldId, url);
    controls.audioPreview.src = url;
    controls.audioPreview.hidden = false;
  } else {
    const url = URL.createObjectURL(file);
    previewUrls.set(fieldId, url);
    controls.photoPreview.src = url;
    controls.photoPreview.hidden = false;
  }
  setFieldStatus(fieldId, 'Ready to attach.');
  return true;
}

function updateRecordingControls() {
  for (const [fieldId, controls] of fieldMedia) {
    if (controls.field.type !== 'audio') continue;
    const isCurrent = recordingState?.fieldId === fieldId;
    const isRecording = isCurrent && recordingState.recorder?.state === 'recording';
    controls.recordButton.disabled = Boolean(recordingState);
    controls.stopButton.disabled = !isRecording;
    controls.fileInput.disabled = Boolean(recordingState);
    controls.clearButton.disabled = Boolean(recordingState) || !selectedFiles.has(fieldId);
  }
  elements.saveEntry.disabled = Boolean(recordingState);
}

function makeButton(text, className, label) {
  const button = document.createElement('button');
  button.className = className;
  button.type = 'button';
  button.textContent = text;
  if (label) button.setAttribute('aria-label', label);
  return button;
}

function makeMediaField(field, wrapper, entry, hasExistingValue) {
  const title = document.createElement('p');
  title.className = 'entry-field-label';
  title.textContent = field.label;

  const controls = {
    field,
    hasExistingValue,
    fileInput: document.createElement('input'),
    status: document.createElement('p'),
    existingPreview: document.createElement('div'),
    clearButton: makeButton('Remove file', 'button button-remove'),
  };
  controls.fileInput.type = 'file';
  controls.fileInput.accept = field.type === 'photo' ? 'image/*' : 'audio/*';
  controls.fileInput.setAttribute('aria-label', `Choose ${field.type} for ${field.label}`);
  if (field.type === 'photo') controls.fileInput.setAttribute('capture', 'environment');
  controls.status.className = 'entry-field-help';
  controls.status.setAttribute('role', 'status');
  controls.existingPreview.className = 'entry-existing-preview';
  controls.existingPreview.hidden = !hasExistingValue;
  controls.clearButton.disabled = true;
  controls.clearButton.addEventListener('click', () => clearSelectedFile(field.id));
  if (hasExistingValue) {
    controls.removeExisting = document.createElement('input');
    controls.removeExisting.type = 'checkbox';
    controls.removeExisting.className = 'entry-clear-value';
    const removeLabel = document.createElement('label');
    removeLabel.className = 'entry-clear-label';
    removeLabel.append(controls.removeExisting, document.createTextNode('Remove existing attachment'));
    controls.removeExistingLabel = removeLabel;
  } else if (entry) {
    controls.status.classList.add('entry-field-missing');
    controls.status.textContent = 'No value is saved for this entry. Choose a file to add an attachment.';
  }

  const fileLabel = document.createElement('label');
  fileLabel.className = 'button button-secondary file-picker';
  const fileLabelText = document.createElement('span');
  fileLabelText.textContent = field.type === 'photo' ? 'Choose photo' : 'Choose audio';
  fileLabel.append(fileLabelText, controls.fileInput);
  controls.fileInput.addEventListener('change', () => {
    const file = controls.fileInput.files[0];
    if (file) setSelectedFile(field.id, file);
  });

  const actions = document.createElement('div');
  actions.className = 'media-actions';
  actions.append(fileLabel);

  if (field.type === 'photo') {
    controls.photoPreview = document.createElement('img');
    controls.photoPreview.className = 'entry-photo-input-preview';
    controls.photoPreview.alt = `Preview of ${field.label}`;
    controls.photoPreview.hidden = true;
    controls.takePhotoButton = makeButton('Take photo', 'button button-secondary');
    controls.takePhotoButton.addEventListener('click', () => openCamera(field.id));
    actions.append(controls.takePhotoButton);
    wrapper.append(title, actions, controls.existingPreview, controls.photoPreview, controls.status, controls.clearButton);
  } else {
    controls.recordButton = makeButton('Record audio', 'button button-secondary');
    controls.stopButton = makeButton('Stop recording', 'button button-quiet');
    controls.stopButton.disabled = true;
    controls.audioPreview = document.createElement('audio');
    controls.audioPreview.className = 'entry-audio-preview';
    controls.audioPreview.controls = true;
    controls.audioPreview.preload = 'metadata';
    controls.audioPreview.hidden = true;
    controls.recordButton.addEventListener('click', () => startAudioRecording(field.id));
    controls.stopButton.addEventListener('click', stopAudioRecording);
    actions.append(controls.recordButton, controls.stopButton);
    wrapper.append(title, actions, controls.existingPreview, controls.audioPreview, controls.status, controls.clearButton);
  }

  if (controls.removeExistingLabel) wrapper.append(controls.removeExistingLabel);
  fieldMedia.set(field.id, controls);
}

function makeEntryField(field, entry) {
  const wrapper = document.createElement('div');
  wrapper.className = 'entry-field';
  const hasValue = Boolean(entry && Object.prototype.hasOwnProperty.call(entry.values, field.id));

  if (field.type === 'photo' || field.type === 'audio') {
    makeMediaField(field, wrapper, entry, hasValue);
    return wrapper;
  }

  const label = document.createElement('label');
  label.htmlFor = `entry-field-${field.id}`;
  label.textContent = field.label;

  let control;
  let helpText = '';
  if (field.type === 'text') {
    control = document.createElement('textarea');
    control.rows = 2;
    control.maxLength = 4000;
  } else if (field.type === 'number') {
    control = document.createElement('input');
    control.type = 'number';
    control.step = 'any';
  } else if (field.type === 'quantity') {
    control = document.createElement('div');
    control.className = 'quantity-inputs';
    const number = document.createElement('input');
    number.type = 'number';
    number.step = 'any';
    number.id = `entry-field-${field.id}`;
    number.className = 'quantity-value';
    number.setAttribute('aria-label', `${field.label} value`);
    const unit = document.createElement('select');
    unit.className = 'quantity-unit';
    unit.setAttribute('aria-label', `${field.label} unit`);
    unit.replaceChildren(...quantityUnits(field.measure).map(({ abbr, name }) => {
      const option = document.createElement('option');
      option.value = abbr;
      option.textContent = name;
      return option;
    }));
    unit.value = field.unit;
    control.append(number, unit);
    label.htmlFor = number.id;
  } else if (field.type === 'date-time') {
    control = document.createElement('input');
    control.type = 'datetime-local';
    control.step = '0.001';
    if (field.id === dateTimeFieldId) {
      if (!entry) control.value = localDateTimeInput(new Date());
      control.required = true;
      if (!entry) control.addEventListener('input', () => { control.dataset.edited = 'true'; });
    } else {
      if (!entry) control.value = localDateTimeInput(new Date()).slice(0, 16);
    }
  } else if (field.type === 'duration') {
    control = document.createElement('div');
    control.className = 'duration-inputs';
    const parts = [
      ['hours', 'HH', 6],
      ['minutes', 'MM', 2],
      ['seconds', 'SS', 2],
      ['milliseconds', 'mmm', 3],
    ];
    parts.forEach(([part, placeholder, maxLength], index) => {
      if (index === 3) {
        const decimal = document.createElement('span');
        decimal.className = 'duration-separator';
        decimal.textContent = '.';
        decimal.setAttribute('aria-hidden', 'true');
        control.append(decimal);
      } else if (index > 0) {
        const separator = document.createElement('span');
        separator.className = 'duration-separator';
        separator.textContent = ':';
        separator.setAttribute('aria-hidden', 'true');
        control.append(separator);
      }

      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.pattern = '[0-9]*';
      input.maxLength = maxLength;
      input.placeholder = placeholder;
      input.id = `entry-field-${field.id}-${part}`;
      input.setAttribute('aria-label', `${field.label} ${part}`);
      input.className = `duration-part duration-part-${part}`;
      control.append(input);
    });
    label.htmlFor = `entry-field-${field.id}-hours`;
    helpText = 'Leave any part empty to use 0.';
  } else if (field.type === 'boolean') {
    control = document.createElement('select');
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose yes or no';
    control.append(placeholder);
    for (const [value, text] of [['true', 'Yes'], ['false', 'No']]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      control.append(option);
    }
  } else {
    throw new Error(`The field type "${field.type}" is not supported.`);
  }

  control.id = `entry-field-${field.id}`;
  control.dataset.fieldId = field.id;
  control.classList.add('entry-value-control');
  if (entry && hasValue) {
    const value = entry.values[field.id];
    if (field.type === 'duration') {
      const [clock, milliseconds = ''] = String(value).split('.');
      const [hours = '', minutes = '', seconds = ''] = clock.split(':');
      const parts = [hours, minutes, seconds, milliseconds];
      [...control.querySelectorAll('input')].forEach((input, index) => {
        input.value = parts[index];
      });
    } else if (field.type === 'date-time') {
      control.value = localDateTimeInput(new Date(value));
      if (field.id === dateTimeFieldId) control.dataset.edited = 'true';
    } else if (field.type === 'quantity') {
      if (value && typeof value === 'object') {
        control.querySelector('.quantity-value').value = String(value.value);
        control.querySelector('.quantity-unit').value = value.unit;
      }
    } else {
      control.value = String(value);
    }
  }
  wrapper.append(label, control);
  if (helpText) {
    const help = document.createElement('p');
    help.className = 'entry-field-help';
    help.textContent = helpText;
    wrapper.append(help);
  }
  if (entry && !hasValue) {
    const missing = document.createElement('p');
    missing.className = 'entry-field-help entry-field-missing';
    missing.textContent = 'No value is saved for this entry. Enter a value to add it.';
    wrapper.append(missing);
  }
  return wrapper;
}

function releaseCamera(clearField = true) {
  cameraRequestId += 1;
  if (cameraStream) {
    for (const track of cameraStream.getTracks()) track.stop();
    cameraStream = undefined;
  }
  elements.photoVideo.pause();
  elements.photoVideo.srcObject = null;
  elements.capturePhoto.disabled = true;
  if (clearField) activeCameraFieldId = undefined;
}

function cameraErrorMessage(error) {
  if (!window.isSecureContext) return 'Camera access requires HTTPS or localhost.';
  if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Allow camera access in browser settings or choose a photo instead.';
  }
  if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
    return 'No camera was found. Choose a photo file instead.';
  }
  if (error.name === 'NotReadableError' || error.name === 'AbortError') {
    return 'The camera is busy or unavailable. Close other apps using it, or choose a photo instead.';
  }
  return `Could not start the camera. ${error.message || 'Choose a photo file instead.'}`;
}

function updateCameraPreviewState() {
  if (!cameraStream || !elements.photoVideo.videoWidth) return;
  elements.capturePhoto.disabled = false;
  elements.photoCameraStatus.textContent = 'Camera ready. Frame your photo, then take it.';
}

async function openCamera(fieldId) {
  if (elements.photoDialog.open) return;
  activeCameraFieldId = fieldId;
  elements.photoDialog.showModal();
  elements.capturePhoto.disabled = true;
  elements.photoCameraStatus.textContent = 'Requesting camera permission…';

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    elements.photoCameraStatus.textContent = cameraErrorMessage(new Error('Camera API unavailable'));
    return;
  }

  const requestId = ++cameraRequestId;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    });
    if (requestId !== cameraRequestId || !elements.photoDialog.open) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    cameraStream = stream;
    elements.photoVideo.srcObject = stream;
    await elements.photoVideo.play();
    if (requestId === cameraRequestId) updateCameraPreviewState();
  } catch (error) {
    if (requestId !== cameraRequestId || !elements.photoDialog.open) return;
    releaseCamera(false);
    elements.photoCameraStatus.textContent = cameraErrorMessage(error);
  }
}

async function capturePhoto() {
  const video = elements.photoVideo;
  const fieldId = activeCameraFieldId;
  if (!fieldId || !cameraStream || !video.videoWidth || !video.videoHeight) return;

  elements.capturePhoto.disabled = true;
  elements.photoCameraStatus.textContent = 'Capturing photo…';
  try {
    const maxDimension = 2048;
    const scale = Math.min(1, maxDimension / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photo capture is unavailable in this browser.');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('The camera photo could not be created.');

    const file = new File([blob], `photo-${Date.now()}.jpg`, {
      type: blob.type || 'image/jpeg',
      lastModified: Date.now(),
    });
    if (setSelectedFile(fieldId, file)) {
      const controls = fieldMedia.get(fieldId);
      controls.fileInput.value = '';
      setFieldStatus(fieldId, 'Photo captured and ready to attach.');
      elements.photoDialog.close();
    } else {
      elements.photoCameraStatus.textContent = 'This photo is too large. Try another photo or choose a file.';
      elements.capturePhoto.disabled = !cameraStream;
    }
  } catch (error) {
    elements.photoCameraStatus.textContent = `${error.message} You can choose a photo file instead.`;
    elements.capturePhoto.disabled = !cameraStream;
  }
}

function recordingType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
  const supportedTypes = [
    'audio/mp4',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  return supportedTypes.find((type) => MediaRecorder.isTypeSupported(type));
}

function microphoneErrorMessage(error) {
  if (!window.isSecureContext) return 'Microphone access requires HTTPS or localhost. You can choose an audio file instead.';
  if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
    return 'Microphone permission was denied. Allow microphone access or choose an audio file instead.';
  }
  if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
    return 'No microphone was found. Choose an audio file instead.';
  }
  if (error.name === 'NotReadableError' || error.name === 'AbortError') {
    return 'The microphone is busy or unavailable. Close other apps using it, or choose an audio file instead.';
  }
  return `Could not start microphone recording. ${error.message || 'Choose an audio file instead.'}`;
}

function releaseMicrophone(stream) {
  if (stream) {
    for (const track of stream.getTracks()) track.stop();
  }
}

function formatElapsed(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function finishAudioRecording(state) {
  window.clearInterval(state.timer);
  releaseMicrophone(state.stream);
  if (recordingState === state) recordingState = undefined;
  updateRecordingControls();
  if (state.cancelled) return;

  if (state.error) {
    setFieldStatus(state.fieldId, `Recording failed. ${state.error.message}`, true);
    return;
  }
  if (state.tooLarge) {
    setFieldStatus(state.fieldId, 'Recording reached the 25 MB limit. Record a shorter clip.', true);
    return;
  }

  const mimeType = state.recorder.mimeType || state.chunks.find((chunk) => chunk.type)?.type || state.mimeType;
  const blob = new Blob(state.chunks, { type: mimeType });
  if (!blob.size) {
    setFieldStatus(state.fieldId, 'No audio was captured. Check the microphone and try again.', true);
    return;
  }
  if (blob.size > maxAudioBytes) {
    setFieldStatus(state.fieldId, 'Recording exceeds the 25 MB limit. Record a shorter clip.', true);
    return;
  }
  const extension = audioExtensions[mimeType.split(';')[0]] || 'audio';
  const file = new File([blob], `recording-${Date.now()}.${extension}`, {
    type: mimeType || 'application/octet-stream',
    lastModified: Date.now(),
  });
  if (setSelectedFile(state.fieldId, file)) setFieldStatus(state.fieldId, 'Recording ready to attach.');
}

async function startAudioRecording(fieldId) {
  if (recordingState) return;
  const controls = fieldMedia.get(fieldId);
  if (!controls) return;
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
    setFieldStatus(fieldId, 'This browser cannot record audio. Choose an audio file instead.', true);
    return;
  }
  const mimeType = recordingType();
  if (!mimeType) {
    setFieldStatus(fieldId, 'This browser has no supported recording format. Choose an audio file instead.', true);
    return;
  }

  const state = {
    fieldId,
    controls,
    mimeType,
    chunks: [],
    bytes: 0,
    startedAt: Date.now(),
    cancelled: false,
    tooLarge: false,
  };
  recordingState = state;
  updateRecordingControls();
  setFieldStatus(fieldId, 'Requesting microphone permission…');
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (recordingState !== state || state.cancelled) {
      releaseMicrophone(state.stream);
      return;
    }
    state.recorder = new MediaRecorder(state.stream, { mimeType });
    state.recorder.addEventListener('dataavailable', (event) => {
      if (!event.data.size || state.tooLarge) return;
      state.chunks.push(event.data);
      state.bytes += event.data.size;
      if (state.bytes > maxAudioBytes) {
        state.tooLarge = true;
        setFieldStatus(fieldId, 'Recording reached the 25 MB limit. Finishing…', true);
        if (state.recorder.state === 'recording') state.recorder.stop();
      }
    });
    state.recorder.addEventListener('error', (event) => {
      state.error = event.error || new Error('The browser could not record audio.');
      if (state.recorder.state === 'recording') state.recorder.stop();
    });
    state.recorder.addEventListener('stop', () => finishAudioRecording(state), { once: true });
    state.recorder.start(1000);
    state.startedAt = Date.now();
    setFieldStatus(fieldId, 'Recording… 00:00');
    state.timer = window.setInterval(() => {
      if (recordingState === state) {
        setFieldStatus(fieldId, `Recording… ${formatElapsed(Date.now() - state.startedAt)}`);
      }
    }, 1000);
    updateRecordingControls();
  } catch (error) {
    releaseMicrophone(state.stream);
    if (recordingState === state) recordingState = undefined;
    updateRecordingControls();
    setFieldStatus(fieldId, microphoneErrorMessage(error), true);
  }
}

function stopAudioRecording() {
  const state = recordingState;
  if (!state?.recorder || state.recorder.state !== 'recording') return;
  state.controls.stopButton.disabled = true;
  setFieldStatus(state.fieldId, 'Finishing recording…');
  state.recorder.stop();
}

function resetCaptures() {
  releaseCamera();
  if (recordingState) {
    const state = recordingState;
    state.cancelled = true;
    window.clearInterval(state.timer);
    if (state.recorder?.state === 'recording') state.recorder.stop();
    releaseMicrophone(state.stream);
    recordingState = undefined;
  }
  for (const fieldId of [...selectedFiles.keys()]) clearSelectedFile(fieldId);
  updateRecordingControls();
}

function setSignedIn(account) {
  const signedIn = Boolean(account);
  elements.accountLabel.textContent = signedIn ? account.name || account.username : 'Not signed in';
  elements.authButton.textContent = signedIn ? 'Sign out' : 'Sign in';
  elements.authButton.hidden = !isAuthConfigured;
  elements.signedOutPanel.hidden = signedIn;
  elements.entryPanel.hidden = !signedIn;
  elements.setupNotice.hidden = isAuthConfigured;
  if (!signedIn) {
    resetCaptures();
    elements.form.reset();
    elements.fields.replaceChildren();
    elements.retiredFields.replaceChildren();
    elements.retiredFields.hidden = true;
    fieldMedia.clear();
    activeList = undefined;
    activeEntry = undefined;
  }
}

async function renderList(list, entry) {
  activeList = list;
  activeEntry = entry;
  resetCaptures();
  fieldMedia.clear();
  document.title = `${entry ? 'Edit entry' : 'Add entry'} — ${list.name} — Little Things`;
  elements.mode.textContent = entry ? 'Edit entry' : 'New entry';
  elements.title.textContent = entry ? `Edit entry in ${list.name}` : `Add to ${list.name}`;
  elements.description.textContent = list.description;
  const url = listUrl(list.id);
  elements.back.href = url;
  elements.cancel.href = url;
  elements.saveEntry.textContent = entry ? 'Save changes' : 'Save entry';
  elements.fields.replaceChildren(...list.fields.map((field) => makeEntryField(field, entry)));
  elements.timestampOnlyNote.hidden = Boolean(entry) || list.fields.length > 0;

  const listedFieldIds = new Set(list.fields.map((field) => field.id));
  const retiredFieldIds = entry
    ? Object.keys(entry.values).filter((fieldId) => !listedFieldIds.has(fieldId))
    : [];
  elements.retiredFields.replaceChildren();
  elements.retiredFields.hidden = retiredFieldIds.length === 0;
  if (retiredFieldIds.length) {
    const retiredSection = document.createElement('fieldset');
    retiredSection.className = 'retired-field-list';
    const title = document.createElement('legend');
    title.textContent = 'Retired fields';
    const help = document.createElement('p');
    help.className = 'field-help';
    help.textContent = 'These values belong to fields no longer on this list. Check any you want to delete from this entry.';
    retiredSection.append(title, help);
    for (const fieldId of retiredFieldIds) {
      const label = document.createElement('label');
      label.className = 'entry-clear-label';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.dataset.removedFieldId = fieldId;
      const fieldValue = entry.values[fieldId];
      const displayValue = fieldValue && typeof fieldValue === 'object'
        ? (typeof fieldValue.id === 'string' ? 'Saved attachment' : 'Saved structured value')
        : String(fieldValue);
      label.append(checkbox, document.createTextNode(`Delete ${fieldId}: ${displayValue}`));
      retiredSection.append(label);
    }
    elements.retiredFields.append(retiredSection);
  }

  for (const field of list.fields) {
    if ((field.type !== 'photo' && field.type !== 'audio') || !entry || !Object.prototype.hasOwnProperty.call(entry.values, field.id)) continue;
    const controls = fieldMedia.get(field.id);
    try {
      const url = await getAttachmentUrl(entry.values[field.id].id);
      if (field.type === 'photo') {
        const image = document.createElement('img');
        image.className = 'entry-photo-input-preview';
        image.alt = `Current ${field.label}`;
        image.src = url;
        controls.existingPreview.append(image);
      } else {
        const audio = document.createElement('audio');
        audio.className = 'entry-audio-preview';
        audio.controls = true;
        audio.preload = 'metadata';
        audio.src = url;
        controls.existingPreview.append(audio);
      }
    } catch (error) {
      setFieldStatus(field.id, `Current attachment preview unavailable. ${error.message}`, true);
    }
  }
  updateRecordingControls();
}

function collectEntryData(list) {
  const values = {};
  const files = {};
  const removedFieldIds = [...elements.retiredFields.querySelectorAll('[data-removed-field-id]:checked')]
    .map((input) => input.dataset.removedFieldId);
  const controls = new Map(
    [...elements.fields.querySelectorAll('.entry-value-control')].map((control) => [control.dataset.fieldId, control]),
  );

  for (const field of list.fields) {
    if (field.type === 'photo' || field.type === 'audio') {
      const mediaControls = fieldMedia.get(field.id);
      if (selectedFiles.has(field.id)) {
        files[field.id] = selectedFiles.get(field.id);
        if (activeEntry) values[field.id] = true;
      } else if (
        activeEntry &&
        Object.prototype.hasOwnProperty.call(activeEntry.values, field.id) &&
        !mediaControls.removeExisting.checked
      ) {
        values[field.id] = true;
      }
      continue;
    }

    const control = controls.get(field.id);
    if (!control) throw new Error(`Could not read the "${field.label}" field.`);
    if (field.type === 'quantity') {
      const number = control.querySelector('.quantity-value');
      const unit = control.querySelector('.quantity-unit');
      if (!number.value.trim()) continue;
      const quantity = Number(number.value);
      if (!Number.isFinite(quantity)) throw new Error(`${field.label} must be a valid number.`);
      if (!unit.value) throw new Error(`${field.label} needs a unit.`);
      values[field.id] = { value: quantity, unit: unit.value };
      continue;
    }
    if (field.type === 'duration') {
      const inputs = [...control.querySelectorAll('input')];
      const parts = inputs.map((input) => input.value);
      if (activeEntry && parts.every((part) => !part.trim())) continue;
      const duration = formatDurationParts(...parts);
      if (!duration) throw new Error(`${field.label} must contain valid hours, minutes, seconds, and milliseconds.`);
      values[field.id] = duration;
      continue;
    }

    if (!control.value.trim()) continue;

    if (field.type === 'text') {
      values[field.id] = control.value.trim();
    } else if (field.type === 'number') {
      const number = Number(control.value);
      if (!Number.isFinite(number)) throw new Error(`${field.label} must be a valid number.`);
      values[field.id] = number;
    } else if (field.type === 'date-time') {
      if (field.id === dateTimeFieldId && !activeEntry && !control.dataset.edited) continue;
      const date = new Date(control.value);
      if (Number.isNaN(date.getTime())) throw new Error(`${field.label} must be a valid date and time.`);
      values[field.id] = date.toISOString();
    } else if (field.type === 'boolean') {
      values[field.id] = control.value === 'true';
    } else {
      throw new Error(`The field type "${field.type}" is not supported.`);
    }
  }
  return { values, files, removedFieldIds };
}

async function refreshList() {
  const query = new URLSearchParams(window.location.search);
  const id = query.get('listId');
  try {
    const list = await loadList(id);
    let entry;
    if (query.has('entryId')) {
      entry = (await loadEntries(list)).find((candidate) => candidate.id === query.get('entryId'));
      if (!entry) throw new Error('This entry could not be found in the selected list.');
    }
    await renderList(list, entry);
  } catch (error) {
    showStatus(error.message, true);
  }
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
elements.closePhotoDialog.addEventListener('click', () => elements.photoDialog.close());
elements.photoDialog.addEventListener('close', () => releaseCamera());
elements.photoVideo.addEventListener('canplay', updateCameraPreviewState);
elements.capturePhoto.addEventListener('click', capturePhoto);
elements.choosePhotoFromDialog.addEventListener('click', () => {
  const controls = fieldMedia.get(activeCameraFieldId);
  elements.photoDialog.close();
  controls?.fileInput.click();
});

elements.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!activeList) {
    showStatus('The list could not be loaded. Return to your lists and try again.', true);
    return;
  }
  if (recordingState) {
    showStatus('Stop the audio recording before saving the entry.', true);
    return;
  }

  elements.saveEntry.disabled = true;
  showStatus(activeEntry ? 'Saving your entry changes to OneDrive…' : 'Saving your entry and attachments to OneDrive…');
  try {
    const { values, files, removedFieldIds } = collectEntryData(activeList);
    await runBusy(activeEntry ? 'Saving entry changes to OneDrive…' : 'Saving your entry to OneDrive…', async () => {
      if (activeEntry) {
        await updateEntry(activeList, activeEntry, values, files, removedFieldIds);
      } else {
        await createEntry(activeList, values, files);
      }
      navigate(listUrl(activeList.id));
    });
  } catch (error) {
    showStatus(`Could not ${activeEntry ? 'update' : 'save'} the entry. ${error.message}`, true);
  } finally {
    elements.saveEntry.disabled = false;
  }
});

window.addEventListener('pagehide', () => {
  releaseCamera();
  if (recordingState) {
    recordingState.cancelled = true;
    window.clearInterval(recordingState.timer);
    if (recordingState.recorder?.state === 'recording') recordingState.recorder.stop();
    releaseMicrophone(recordingState.stream);
    recordingState = undefined;
  }
  for (const url of previewUrls.values()) URL.revokeObjectURL(url);
  previewUrls.clear();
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
  if (account) await refreshList();
}

runBusy('Loading your list…', initializePage);
