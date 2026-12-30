import { graphRequest } from './auth.js';

export const maxAudioBytes = 25 * 1024 * 1024;
const audioExtensions = {
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
};

export async function uploadAudio(blob) {
  if (!blob.type.startsWith('audio/')) throw new Error('The recording has an unsupported audio type.');
  if (blob.size > maxAudioBytes) throw new Error('This test supports recordings up to 25 MB. Record a shorter clip and try again.');
  if (!blob.size) throw new Error('The recording is empty. Try recording again.');

  const extension = audioExtensions[blob.type.split(';')[0]] || 'audio';
  const fileName = `audio-test-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
  const response = await graphRequest(`/me/drive/special/approot:/${encodeURIComponent(fileName)}:/content`, {
    method: 'PUT',
    body: blob,
    headers: { 'Content-Type': blob.type },
  });
  const driveItem = await response.json();
  if (!driveItem.id || !driveItem.name) throw new Error('OneDrive did not confirm the uploaded audio file.');
  return { id: driveItem.id, name: driveItem.name };
}

export async function getUploadedAudioUrl(driveItemId) {
  const response = await graphRequest(`/me/drive/items/${encodeURIComponent(driveItemId)}`);
  const driveItem = await response.json();
  const downloadUrl = driveItem['@microsoft.graph.downloadUrl'];
  if (!downloadUrl) throw new Error('OneDrive did not return a playback URL for the uploaded recording.');
  return downloadUrl;
}
