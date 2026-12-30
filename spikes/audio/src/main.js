import './style.css';
import { initializeAuth, isAuthConfigured, signIn, signOut } from './auth.js';
import { getUploadedAudioUrl, maxAudioBytes, uploadAudio } from './storage.js';

const elements = {
  accountLabel: document.querySelector('#account-label'),
  authButton: document.querySelector('#auth-button'),
  setupNotice: document.querySelector('#setup-notice'),
  recordButton: document.querySelector('#record-button'),
  stopButton: document.querySelector('#stop-button'),
  elapsedTime: document.querySelector('#elapsed-time'),
  status: document.querySelector('#recording-status'),
  reviewPanel: document.querySelector('#review-panel'),
  recordingDetails: document.querySelector('#recording-details'),
  audioPreview: document.querySelector('#audio-preview'),
  audioFile: document.querySelector('#audio-file'),
  uploadButton: document.querySelector('#upload-button'),
  discardButton: document.querySelector('#discard-button'),
  uploadedPanel: document.querySelector('#uploaded-panel'),
  uploadedDetails: document.querySelector('#uploaded-details'),
  uploadedAudio: document.querySelector('#uploaded-audio'),
};

let account;
let recorder;
let microphoneStream;
let recordingChunks = [];
let currentRecording;
let previewUrl;
let recordingStartedAt;
let elapsedTimer;

function showStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('is-error', isError);
}

function formatDuration(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function updateElapsedTime() {
  if (recordingStartedAt) {
    elements.elapsedTime.textContent = formatDuration(Date.now() - recordingStartedAt);
  }
}

function releaseMicrophone() {
  if (microphoneStream) {
    for (const track of microphoneStream.getTracks()) track.stop();
    microphoneStream = undefined;
  }
}

function clearPreviewUrl() {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }
}

function clearUploadedPlayback() {
  elements.uploadedAudio.pause();
  elements.uploadedAudio.removeAttribute('src');
  elements.uploadedAudio.load();
  elements.uploadedPanel.hidden = true;
  elements.uploadedDetails.textContent = '';
}

function setAccount(nextAccount) {
  account = nextAccount;
  elements.accountLabel.textContent = account ? account.name || account.username : 'Not signed in';
  elements.authButton.textContent = account ? 'Sign out' : 'Sign in';
  elements.authButton.hidden = !isAuthConfigured;
  elements.setupNotice.hidden = isAuthConfigured;
  elements.uploadButton.disabled = !account || !currentRecording || currentRecording.size > maxAudioBytes;
}

function recordingType() {
  if (typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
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
  if (!window.isSecureContext) return 'Microphone access requires HTTPS (or localhost).';
  if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
    return 'Microphone permission was denied. Allow microphone access in browser settings and try again.';
  }
  if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
    return 'No microphone was found on this device.';
  }
  if (error.name === 'NotReadableError' || error.name === 'AbortError') {
    return 'The microphone is busy or unavailable. Close other apps using it and try again.';
  }
  return `Could not start microphone recording. ${error.message || 'Check browser permissions and try again.'}`;
}

function showRecording(blob) {
  clearPreviewUrl();
  currentRecording = blob;
  previewUrl = URL.createObjectURL(blob);
  elements.audioPreview.src = previewUrl;
  elements.reviewPanel.hidden = false;
  elements.uploadedPanel.hidden = true;
  elements.recordingDetails.textContent = `${blob.type || 'Unknown audio format'} · ${(blob.size / (1024 * 1024)).toFixed(2)} MB · ${elements.elapsedTime.textContent}`;
  const underLimit = blob.size <= maxAudioBytes;
  elements.uploadButton.disabled = !account || !underLimit;
  showStatus(underLimit ? 'Recording ready to review or upload.' : 'Recording exceeds the 25 MB test limit. Record a shorter clip.');
}

async function startRecording() {
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    showStatus('This browser does not support microphone recording. Try a current mobile browser or choose an audio file.', true);
    elements.reviewPanel.hidden = false;
    return;
  }

  const mimeType = recordingType();
  if (!mimeType) {
    showStatus('This browser does not report a supported recording format. Try a current mobile browser or choose an audio file.', true);
    elements.reviewPanel.hidden = false;
    return;
  }

  elements.recordButton.disabled = true;
  showStatus('Requesting microphone permission…');
  try {
    microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recordingChunks = [];
    recorder = new MediaRecorder(microphoneStream, { mimeType });
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size) recordingChunks.push(event.data);
    });
    recorder.addEventListener('stop', () => {
      window.clearInterval(elapsedTimer);
      updateElapsedTime();
      releaseMicrophone();
      const blob = new Blob(recordingChunks, { type: recorder.mimeType || mimeType });
      recordingChunks = [];
      recorder = undefined;
      elements.recordButton.disabled = false;
      elements.stopButton.disabled = true;
      if (blob.size) showRecording(blob);
      else showStatus('No audio was captured. Check the microphone and try again.', true);
    }, { once: true });
    recorder.start(1000);
    recordingStartedAt = Date.now();
    elements.elapsedTime.textContent = '00:00';
    elements.recordButton.disabled = true;
    elements.stopButton.disabled = false;
    elements.reviewPanel.hidden = true;
    elements.uploadedPanel.hidden = true;
    elements.uploadedAudio.pause();
    showStatus('Recording. Keep this page open; tap Stop when finished.');
    elapsedTimer = window.setInterval(updateElapsedTime, 250);
  } catch (error) {
    releaseMicrophone();
    elements.recordButton.disabled = false;
    elements.reviewPanel.hidden = false;
    showStatus(microphoneErrorMessage(error), true);
  }
}

function stopRecording() {
  if (recorder?.state === 'recording') {
    recorder.stop();
    showStatus('Finishing recording…');
  }
}

async function uploadRecording() {
  if (!currentRecording || !account) return;
  elements.uploadButton.disabled = true;
  elements.discardButton.disabled = true;
  showStatus('Uploading recording to your OneDrive app folder…');
  try {
    const driveItem = await uploadAudio(currentRecording);
    elements.uploadedDetails.textContent = driveItem.name;
    elements.uploadedPanel.hidden = false;
    try {
      const downloadUrl = await getUploadedAudioUrl(driveItem.id);
      elements.uploadedAudio.src = downloadUrl;
      showStatus('Uploaded. Use the player above to check the OneDrive copy.');
    } catch (error) {
      showStatus(`Recording uploaded, but OneDrive playback could not be loaded. ${error.message}`, true);
    }
  } catch (error) {
    elements.uploadButton.disabled = !account || currentRecording.size > maxAudioBytes;
    showStatus(`Could not upload the recording. ${error.message}`, true);
  } finally {
    elements.discardButton.disabled = false;
  }
}

function discardRecording() {
  elements.audioPreview.pause();
  elements.audioPreview.removeAttribute('src');
  elements.audioPreview.load();
  clearUploadedPlayback();
  clearPreviewUrl();
  currentRecording = undefined;
  elements.audioFile.value = '';
  elements.reviewPanel.hidden = true;
  elements.recordingDetails.textContent = '';
  elements.uploadButton.disabled = true;
  elements.elapsedTime.textContent = '00:00';
  showStatus('Recording discarded. Ready to try again.');
}

elements.authButton.addEventListener('click', async () => {
  elements.authButton.disabled = true;
  try {
    if (account) {
      await signOut();
      setAccount(undefined);
      showStatus('Signed out. You can still record and preview clips.');
    } else {
      setAccount(await signIn());
      showStatus('Signed in. Record a clip, then upload it to your OneDrive app folder.');
    }
  } catch (error) {
    showStatus(`Microsoft sign-in failed. ${error.message}`, true);
  } finally {
    elements.authButton.disabled = false;
  }
});

elements.recordButton.addEventListener('click', startRecording);
elements.stopButton.addEventListener('click', stopRecording);
elements.uploadButton.addEventListener('click', uploadRecording);
elements.discardButton.addEventListener('click', discardRecording);

elements.audioFile.addEventListener('change', () => {
  const file = elements.audioFile.files[0];
  if (!file) return;
  window.clearInterval(elapsedTimer);
  elements.elapsedTime.textContent = '00:00';
  clearUploadedPlayback();
  showRecording(file);
  showStatus('Audio file ready to review or upload.');
});

window.addEventListener('pagehide', () => {
  if (recorder?.state === 'recording') recorder.stop();
  releaseMicrophone();
  clearPreviewUrl();
});

async function initializeApp() {
  try {
    setAccount(await initializeAuth());
    if (account) showStatus('Signed in. Record a clip, then upload it to your OneDrive app folder.');
  } catch (error) {
    setAccount(undefined);
    showStatus(`Microsoft sign-in could not initialize. ${error.message}`, true);
  }
}

initializeApp();
