import { graphRequest } from './auth.js';
import { dateTimeFieldId, entryDateTime, entryFileName } from './entry-date.js';
import { formatDuration } from './duration.js';
import { isQuantityUnit } from './quantity.js';

const listsFolderName = 'lists';
const metadataFileName = 'list.json';
const maxPhotoBytes = 4 * 1024 * 1024;
const maxAudioBytes = 25 * 1024 * 1024;
const supportedFieldTypes = new Set(['text', 'number', 'quantity', 'date-time', 'duration', 'boolean', 'photo', 'audio']);

async function getDriveItem(path) {
  const response = await graphRequest(path);
  return response.json();
}

function graphPathForNextLink(nextLink) {
  const url = new URL(nextLink);
  if (url.origin !== 'https://graph.microsoft.com') {
    throw new Error('OneDrive returned an unexpected paging URL.');
  }
  return `${url.pathname}${url.search}`;
}

async function listChildren(parentId) {
  let path = `/me/drive/items/${encodeURIComponent(parentId)}/children`;
  const items = [];
  while (path) {
    const response = await graphRequest(path);
    const page = await response.json();
    if (!Array.isArray(page.value)) throw new Error('OneDrive returned an invalid folder listing.');
    items.push(...page.value);
    path = page['@odata.nextLink'] ? graphPathForNextLink(page['@odata.nextLink']) : undefined;
  }
  return items;
}

async function createFolder(parentId, name) {
  const response = await graphRequest(`/me/drive/items/${encodeURIComponent(parentId)}/children`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      folder: {},
      '@microsoft.graph.conflictBehavior': 'fail',
    }),
  });
  return response.json();
}

async function getOrCreateFolder(parentId, name) {
  const existing = (await listChildren(parentId)).find((item) => item.name === name && item.folder);
  if (existing) return existing;

  try {
    return await createFolder(parentId, name);
  } catch (error) {
    if (error.status !== 409) throw error;
    const createdByAnotherRequest = (await listChildren(parentId)).find((item) => item.name === name && item.folder);
    if (createdByAnotherRequest) return createdByAnotherRequest;
    throw error;
  }
}

async function getListsFolder(createIfMissing) {
  const appRoot = await getDriveItem('/me/drive/special/approot');
  const children = await listChildren(appRoot.id);
  const listsFolder = children.find((item) => item.name === listsFolderName && item.folder);
  if (listsFolder || !createIfMissing) return listsFolder;
  return getOrCreateFolder(appRoot.id, listsFolderName);
}

async function findListFolder(id) {
  const listsFolder = await getListsFolder(false);
  if (!listsFolder) throw new Error('This list could not be found in your OneDrive.');
  const folder = (await listChildren(listsFolder.id)).find((item) => item.name === id && item.folder);
  if (!folder) throw new Error('This list could not be found in your OneDrive.');
  return folder;
}

async function findChildFolder(parentId, name) {
  const folder = (await listChildren(parentId)).find((item) => item.name === name && item.folder);
  if (!folder) throw new Error(`The list folder is missing its "${name}" directory.`);
  return folder;
}

async function readListFile(folderId) {
  const response = await graphRequest(`/me/drive/items/${encodeURIComponent(folderId)}:/${metadataFileName}:/content`);
  const list = await response.json();
  if (!list || typeof list !== 'object' || Array.isArray(list)) {
    throw new Error('A list metadata file contains invalid JSON.');
  }
  return list;
}

function validateList(list, expectedId) {
  if (list.id !== expectedId || typeof list.name !== 'string' || typeof list.description !== 'string' || !Array.isArray(list.fields)) {
    throw new Error(`The list metadata for "${expectedId}" is incomplete or does not match its folder.`);
  }
  if (list.schemaVersion !== 1) throw new Error(`The list "${expectedId}" uses an unsupported schema version.`);
  if (list.fields.some((field) => (
    !field ||
    typeof field.id !== 'string' ||
    typeof field.label !== 'string' ||
    typeof field.type !== 'string' ||
    field.multiple !== false
  ))) {
    throw new Error(`The list "${expectedId}" contains an invalid field definition.`);
  }
  if (list.fields.some((field) => (
    field.type === 'quantity' &&
    (
      typeof field.measure !== 'string' ||
      typeof field.unit !== 'string' ||
      !isQuantityUnit(field.measure, field.unit)
    )
  ))) {
    throw new Error(`The list "${expectedId}" contains an invalid quantity field definition.`);
  }
  return list;
}

async function saveListFile(folderId, list) {
  const content = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' });
  await graphRequest(`/me/drive/items/${encodeURIComponent(folderId)}:/${metadataFileName}:/content`, {
    method: 'PUT',
    body: content,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function deleteFolder(folderId) {
  await graphRequest(`/me/drive/items/${encodeURIComponent(folderId)}`, { method: 'DELETE' });
}

export async function loadLists() {
  const listsFolder = await getListsFolder(false);
  if (!listsFolder) return [];

  const folders = (await listChildren(listsFolder.id)).filter((item) => item.folder);
  const lists = await Promise.all(folders.map(async (folder) => validateList(await readListFile(folder.id), folder.name)));
  return lists.sort((left, right) => left.name.localeCompare(right.name));
}

export async function loadList(id) {
  if (!id) throw new Error('This list link is missing its ID.');
  const folder = await findListFolder(id);
  return validateList(await readListFile(folder.id), id);
}

function validateEntry(entry, fileName, list) {
  if (
    !entry ||
    typeof entry !== 'object' ||
    typeof entry.id !== 'string' ||
    entry.listId !== list.id ||
    entry.schemaVersion !== 1 ||
    typeof entry.createdAt !== 'string' ||
    Number.isNaN(Date.parse(entry.createdAt)) ||
    !entry.values ||
    typeof entry.values !== 'object' ||
    Array.isArray(entry.values)
  ) {
    throw new Error(`The entry file "${fileName}" is incomplete or invalid.`);
  }
  const dateTime = entryDateTime(entry.values[dateTimeFieldId]);
  const base = entryFileName(dateTime).slice(0, -5);
  if (fileName !== `${base}.json` && !new RegExp(`^${base.replace('.', '\\.')}~(?:[2-9]|[1-9][0-9]+)\\.json$`).test(fileName)) {
    throw new Error(`The entry file "${fileName}" does not match its date-time value.`);
  }
  return entry;
}

async function readEntryFile(file) {
  const response = await graphRequest(`/me/drive/items/${encodeURIComponent(file.id)}/content`);
  return response.json();
}

function normalizeEntryValues(list, values) {
  const normalized = {};
  for (const field of list.fields) {
    const value = values[field.id];
    if (value === undefined || value === null || value === '') continue;

    if (field.type === 'text' && typeof value === 'string') {
      normalized[field.id] = value;
    } else if (field.type === 'number' && typeof value === 'number' && Number.isFinite(value)) {
      normalized[field.id] = value;
    } else if (field.type === 'duration' && typeof value === 'string') {
      const duration = formatDuration(value);
      if (!duration) throw new Error(`${field.label} must use HH:MM:SS or HH:MM:SS.mmm format.`);
      normalized[field.id] = duration;
    } else if (field.type === 'date-time' && typeof value === 'string' && !Number.isNaN(Date.parse(value))) {
      normalized[field.id] = value;
    } else if (field.type === 'boolean' && typeof value === 'boolean') {
      normalized[field.id] = value;
    } else if (
      field.type === 'quantity' &&
      value &&
      typeof value === 'object' &&
      typeof value.unit === 'string' &&
      typeof value.value === 'number' &&
      Number.isFinite(value.value) &&
      isQuantityUnit(field.measure, value.unit)
    ) {
      normalized[field.id] = { value: value.value, unit: value.unit };
    } else if (field.type === 'photo' || field.type === 'audio') {
      throw new Error(`${field.label} must be uploaded as an attachment.`);
    } else {
      throw new Error(`${field.label} has an invalid value.`);
    }
  }
  normalized[dateTimeFieldId] = entryDateTime(normalized[dateTimeFieldId]);
  return normalized;
}

function validateAttachment(file, field) {
  if (!file.size) throw new Error(`${field.label} file is empty.`);
  if (field.type === 'photo') {
    if (!file.type.startsWith('image/')) throw new Error(`Choose an image for ${field.label}.`);
    if (file.size > maxPhotoBytes) throw new Error(`${field.label} must be smaller than 4 MB.`);
  } else if (field.type === 'audio') {
    if (!file.type.startsWith('audio/')) throw new Error(`Choose an audio file for ${field.label}.`);
    if (file.size > maxAudioBytes) throw new Error(`${field.label} must be 25 MB or smaller.`);
  }
}

async function uploadAttachment(folderId, entryId, field, file, versioned = false) {
  validateAttachment(file, field);
  const safeName = file.name.replace(/[^\w.-]/g, '-').slice(-80) || 'attachment';
  const remoteName = `${entryId}-${field.id}-${versioned ? `${crypto.randomUUID()}-` : ''}${safeName}`;
  const response = await graphRequest(`/me/drive/items/${encodeURIComponent(folderId)}:/${encodeURIComponent(remoteName)}:/content`, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
  });
  const driveItem = await response.json();
  if (!driveItem.id || !driveItem.name) throw new Error(`OneDrive did not confirm the upload for ${field.label}.`);
  return {
    id: driveItem.id,
    name: driveItem.name,
    contentType: file.type || 'application/octet-stream',
    size: file.size,
  };
}

async function deleteDriveItem(id, eTag) {
  await graphRequest(`/me/drive/items/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    ...(eTag ? { headers: { 'If-Match': eTag } } : {}),
  });
}

async function uploadNewEntry(folderId, entry) {
  const content = new Blob([JSON.stringify(entry, null, 2)], { type: 'application/json' });
  for (let suffix = 1; suffix <= 1000; suffix += 1) {
    const name = entryFileName(entry.values[dateTimeFieldId], suffix);
    let file;
    try {
      // Personal OneDrive creates the file only if the name is free; a taken name returns 409.
      const response = await graphRequest(`/me/drive/items/${encodeURIComponent(folderId)}:/${encodeURIComponent(name)}:/content?@microsoft.graph.conflictBehavior=fail`, {
        method: 'PUT',
        body: content,
        headers: { 'Content-Type': 'application/json' },
      });
      file = await response.json();
    } catch (error) {
      if (error.status === 409) continue;
      // A network failure or server error may still have created the file.
      if (error.status === undefined || error.status >= 500 || error.status === 408) {
        const uncertain = new Error(`The entry upload outcome is unknown. Refresh the list before retrying. ${error.message}`);
        uncertain.outcomeUncertain = true;
        throw uncertain;
      }
      throw error;
    }
    if (!file.id || file.name !== name) {
      const error = new Error('OneDrive returned an unexpected entry upload result. Refresh the list before retrying.');
      error.outcomeUncertain = true;
      throw error;
    }
    return file;
  }
  throw new Error('Too many entries have the same date and time. Choose a different time.');
}

export async function loadEntries(list) {
  const listFolder = await findListFolder(list.id);
  const entriesFolder = await findChildFolder(listFolder.id, 'entries');
  const files = (await listChildren(entriesFolder.id)).filter((item) => !item.folder && /\.json$/i.test(item.name));
  const entries = await Promise.all(files.map(async (file) => ({
    ...validateEntry(await readEntryFile(file), file.name, list),
    driveItem: { id: file.id, name: file.name, eTag: file.eTag },
  })));
  return entries.sort((left, right) => (
    left.driveItem.name < right.driveItem.name ? 1 : left.driveItem.name > right.driveItem.name ? -1 : 0
  ));
}

export async function createEntry(list, values, filesByFieldId) {
  const now = new Date().toISOString();
  const normalizedValues = normalizeEntryValues(list, {
    ...values,
    [dateTimeFieldId]: values[dateTimeFieldId] ?? now,
  });
  const fieldsWithFiles = list.fields.filter((field) => filesByFieldId[field.id]);
  if (fieldsWithFiles.some((field) => field.type !== 'photo' && field.type !== 'audio')) {
    throw new Error('Only photo and audio fields can contain attachments.');
  }
  const listFolder = await findListFolder(list.id);
  const entriesFolder = await findChildFolder(listFolder.id, 'entries');
  const attachmentsFolder = await findChildFolder(listFolder.id, 'attachments');
  const id = crypto.randomUUID();
  const uploadedAttachments = [];
  const entry = {
    id,
    listId: list.id,
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    values: normalizedValues,
  };

  try {
    for (const field of fieldsWithFiles) {
      const attachment = await uploadAttachment(attachmentsFolder.id, id, field, filesByFieldId[field.id]);
      uploadedAttachments.push(attachment.id);
      entry.values[field.id] = attachment;
    }

    await uploadNewEntry(entriesFolder.id, entry);
  } catch (error) {
    if (error.outcomeUncertain) {
      throw new Error(`${error.message} Uploaded attachments were kept to avoid losing an entry that may have been saved.`);
    }
    const cleanupErrors = [];
    for (const attachmentId of uploadedAttachments) {
      try {
        await deleteDriveItem(attachmentId);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError.message);
      }
    }
    if (cleanupErrors.length) {
      throw new Error(`${error.message} Uploaded attachment cleanup also failed: ${cleanupErrors.join('; ')}`);
    }
    throw error;
  }

  return entry;
}

export async function updateEntry(list, entry, values, filesByFieldId = {}, removedFieldIds = []) {
  if (!entry.driveItem?.id || !entry.driveItem.eTag) {
    throw new Error('The entry cannot be updated safely. Refresh the list and try again.');
  }
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('The entry values are invalid.');
  }
  if (!filesByFieldId || typeof filesByFieldId !== 'object' || Array.isArray(filesByFieldId)) {
    throw new Error('The entry attachments are invalid.');
  }
  if (!Array.isArray(removedFieldIds) || new Set(removedFieldIds).size !== removedFieldIds.length) {
    throw new Error('The removed fields are invalid.');
  }

  const currentFieldIds = new Set(list.fields.map((field) => field.id));
  const existingFieldIds = new Set(Object.keys(entry.values));
  if (
    Object.keys(values).some((fieldId) => !currentFieldIds.has(fieldId)) ||
    Object.keys(filesByFieldId).some((fieldId) => !currentFieldIds.has(fieldId))
  ) {
    throw new Error('An entry can only contain fields from the current list.');
  }
  if (removedFieldIds.some((fieldId) => !existingFieldIds.has(fieldId) || currentFieldIds.has(fieldId))) {
    throw new Error('Only fields no longer on this list can be removed.');
  }

  const candidateValues = {};
  for (const field of list.fields) {
    if (!Object.prototype.hasOwnProperty.call(values, field.id)) continue;
    if (field.type !== 'photo' && field.type !== 'audio') candidateValues[field.id] = values[field.id];
  }
  for (const fieldId of Object.keys(filesByFieldId)) {
    const field = list.fields.find((item) => item.id === fieldId);
    if (!field || (field.type !== 'photo' && field.type !== 'audio')) {
      throw new Error('Only existing photo or audio fields can be replaced.');
    }
  }
  if (!Object.prototype.hasOwnProperty.call(candidateValues, dateTimeFieldId)) {
    throw new Error('The fixed date-time value cannot be removed.');
  }

  const normalizedValues = normalizeEntryValues(list, candidateValues);
  const { driveItem, ...storedEntry } = entry;
  const updatedValues = { ...entry.values };
  for (const field of list.fields) {
    if (field.type === 'photo' || field.type === 'audio') {
      if (!Object.prototype.hasOwnProperty.call(values, field.id)) {
        delete updatedValues[field.id];
      } else if (!existingFieldIds.has(field.id) && !filesByFieldId[field.id]) {
        throw new Error(`${field.label} must be uploaded as an attachment.`);
      }
    } else if (Object.prototype.hasOwnProperty.call(normalizedValues, field.id)) {
      updatedValues[field.id] = normalizedValues[field.id];
    } else {
      delete updatedValues[field.id];
    }
  }
  for (const fieldId of removedFieldIds) delete updatedValues[fieldId];
  if (JSON.stringify(updatedValues) === JSON.stringify(entry.values) && Object.keys(filesByFieldId).length === 0) return;

  const listFolder = await findListFolder(list.id);
  const entriesFolder = await findChildFolder(listFolder.id, 'entries');
  const updatedEntry = {
    ...storedEntry,
    updatedAt: new Date().toISOString(),
    values: updatedValues,
  };
  const uploadedAttachments = [];
  if (Object.keys(filesByFieldId).length) {
    const attachmentsFolder = await findChildFolder(listFolder.id, 'attachments');
    try {
      for (const [fieldId, file] of Object.entries(filesByFieldId)) {
        const field = list.fields.find((item) => item.id === fieldId);
        const attachment = await uploadAttachment(attachmentsFolder.id, entry.id, field, file, true);
        uploadedAttachments.push(attachment.id);
        updatedEntry.values[fieldId] = attachment;
      }
    } catch (error) {
      const cleanupErrors = [];
      for (const attachmentId of uploadedAttachments) {
        try {
          await deleteDriveItem(attachmentId);
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError.message);
        }
      }
      if (cleanupErrors.length) {
        throw new Error(`${error.message} Replacement attachment cleanup also failed: ${cleanupErrors.join('; ')}`);
      }
      throw error;
    }
  }

  try {
    await uploadNewEntry(entriesFolder.id, updatedEntry);
  } catch (error) {
    if (error.outcomeUncertain) {
      throw new Error(`${error.message} Uploaded attachments were kept to avoid losing an entry that may have been saved.`);
    }
    const cleanupErrors = [];
    for (const attachmentId of uploadedAttachments) {
      try {
        await deleteDriveItem(attachmentId);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError.message);
      }
    }
    if (cleanupErrors.length) {
      throw new Error(`${error.message} Replacement attachment cleanup also failed: ${cleanupErrors.join('; ')}`);
    }
    throw error;
  }

  try {
    await deleteDriveItem(driveItem.id, driveItem.eTag);
  } catch (error) {
    throw new Error(`The updated entry was saved, but the original could not be removed. Both copies may appear; refresh the list before retrying. ${error.message}`);
  }

  const retainedAttachmentIds = new Set(
    Object.values(updatedEntry.values)
      .filter((value) => value && typeof value === 'object' && typeof value.id === 'string')
      .map((value) => value.id),
  );
  const obsoleteAttachmentIds = new Set(
    Object.values(entry.values)
      .filter((value) => value && typeof value === 'object' && typeof value.id === 'string' && !retainedAttachmentIds.has(value.id))
      .map((value) => value.id),
  );
  const cleanupErrors = [];
  for (const attachmentId of obsoleteAttachmentIds) {
    try {
      await deleteDriveItem(attachmentId);
    } catch (error) {
      cleanupErrors.push(error.message);
    }
  }
  if (cleanupErrors.length) {
    throw new Error(`The updated entry was saved, but unused attachments could not be removed: ${cleanupErrors.join('; ')}`);
  }
}

export async function updateEntryDateTime(list, entry, value) {
  const values = {};
  for (const field of list.fields) {
    if (Object.prototype.hasOwnProperty.call(entry.values, field.id)) values[field.id] = entry.values[field.id];
  }
  values[dateTimeFieldId] = value;
  return updateEntry(list, entry, values);
}

export async function getAttachmentUrl(driveItemId) {
  const driveItem = await getDriveItem(`/me/drive/items/${encodeURIComponent(driveItemId)}`);
  const downloadUrl = driveItem['@microsoft.graph.downloadUrl'];
  if (!downloadUrl) throw new Error('OneDrive did not return an attachment preview URL.');
  return downloadUrl;
}

export async function createList(list) {
  const dateTimeFields = list.fields.filter((field) => field.id === dateTimeFieldId);
  if (dateTimeFields.length !== 1 || dateTimeFields[0].label !== 'date-time' || dateTimeFields[0].type !== 'date-time' || dateTimeFields[0].multiple !== false) {
    throw new Error('Every list must include the fixed date-time field.');
  }
  if (
    list.fields.some((field) => (
      field.type === 'quantity' &&
      (
        typeof field.measure !== 'string' ||
        typeof field.unit !== 'string' ||
        !isQuantityUnit(field.measure, field.unit)
      )
    ))
  ) {
    throw new Error('The list contains an invalid quantity field definition.');
  }
  const appRoot = await getDriveItem('/me/drive/special/approot');
  const listsFolder = await getOrCreateFolder(appRoot.id, listsFolderName);
  let listFolder;
  try {
    listFolder = await createFolder(listsFolder.id, list.id);
  } catch (error) {
    if (error.status === 409) {
      const conflictError = new Error(`The list ID "${list.id}" is already in use.`);
      conflictError.status = 409;
      throw conflictError;
    }
    throw error;
  }

  try {
    await createFolder(listFolder.id, 'entries');
    await createFolder(listFolder.id, 'attachments');
    await saveListFile(listFolder.id, list);
  } catch (error) {
    try {
      await deleteFolder(listFolder.id);
    } catch (cleanupError) {
      throw new Error(`${error.message} The incomplete list folder could not be removed: ${cleanupError.message}`);
    }
    throw error;
  }
}

export async function updateList(id, { name, description, fields }) {
  if (!id) throw new Error('This list link is missing its ID.');
  if (typeof name !== 'string' || !name.trim()) throw new Error('A list name is required.');
  if (typeof description !== 'string') throw new Error('A list description must be text.');
  if (!Array.isArray(fields)) throw new Error('The list fields are invalid.');

  const folder = await findListFolder(id);
  const currentList = validateList(await readListFile(folder.id), id);
  const fieldsById = new Map(currentList.fields.map((field) => [field.id, field]));
  const uniqueFieldIds = new Set(fields.map((field) => field?.id));
  if (
    uniqueFieldIds.size !== fields.length ||
    fields.some((field) => (
      !field ||
      typeof field.id !== 'string' ||
      !field.id ||
      typeof field.label !== 'string' ||
      !field.label.trim() ||
      !supportedFieldTypes.has(field.type) ||
      field.multiple !== false ||
      (
        field.type === 'quantity' &&
        (
          typeof field.measure !== 'string' ||
          typeof field.unit !== 'string' ||
          !isQuantityUnit(field.measure, field.unit)
        )
      )
    ))
  ) {
    throw new Error('The list contains an invalid or duplicate field definition.');
  }
  const dateTimeFields = fields.filter((field) => field.id === dateTimeFieldId);
  if (
    dateTimeFields.length !== 1 ||
    dateTimeFields[0].label !== 'date-time' ||
    dateTimeFields[0].type !== 'date-time' ||
    dateTimeFields[0].multiple !== false
  ) throw new Error('Every list must include the fixed date-time field.');

  const labels = fields.map((field) => field.label.trim().toLocaleLowerCase());
  if (new Set(labels).size !== labels.length) throw new Error('Field names must be unique within a list.');
  for (const field of fields) {
    const currentField = fieldsById.get(field.id);
    if (currentField && (field.type !== currentField.type || field.multiple !== currentField.multiple)) {
      throw new Error('Existing field types cannot be changed.');
    }
  }

  const updatedList = {
    ...currentList,
    name: name.trim(),
    description: description.trim(),
    updatedAt: new Date().toISOString(),
    fields: fields.map((field) => ({ ...field, label: field.label.trim() })),
  };
  await saveListFile(folder.id, updatedList);
  return updatedList;
}
