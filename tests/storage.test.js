import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDateTimeField, entryFileName } from '../app/src/entry-date.js';

let graph;
mock.module('../app/src/auth.js', { namedExports: { graphRequest: (...args) => graph(...args) } });
const { createEntry, createList, loadEntries, updateEntry, updateEntryDateTime, updateList } = await import('../app/src/storage.js');

const field = defaultDateTimeField();
const list = { id: 'journal', fields: [field, { id: 'photo', label: 'Photo', type: 'photo', multiple: false }] };

function fakeDrive(initialList = list) {
  const files = new Map();
  let nextId = 1;
  let deleteFailure;
  let collideAtCommit = false;
  let metadata = { ...initialList, name: 'Journal', description: '', schemaVersion: 1 };
  const json = (value) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
  const conflict = () => Object.assign(new Error('Conflict'), { status: 409 });

  graph = async (path, options = {}) => {
    if (path === '/me/drive/special/approot') return json({ id: 'root' });
    if (path === '/me/drive/items/list:/list.json:/content') {
      if (options.method === 'PUT') metadata = JSON.parse(await options.body.text());
      return json(metadata);
    }
    if (path.endsWith('/children')) {
      const id = decodeURIComponent(path.split('/')[4]);
      if (id === 'root') return json({ value: [{ id: 'lists', name: 'lists', folder: {} }] });
      if (id === 'lists') return json({ value: [{ id: 'list', name: 'journal', folder: {} }] });
      if (id === 'list') return json({ value: [{ id: 'entries', name: 'entries', folder: {} }, { id: 'attachments', name: 'attachments', folder: {} }] });
      if (id === 'entries') return json({ value: [...files.values()].map(({ content, ...item }) => item) });
    }
    if (path.endsWith(':/content?@microsoft.graph.conflictBehavior=fail')) {
      assert.equal(options.method, 'PUT');
      const name = decodeURIComponent(path.match(/:\/(.+):\/content\?/)[1]);
      if (collideAtCommit) {
        collideAtCommit = false;
        throw conflict();
      }
      if ([...files.values()].some((file) => file.name === name)) throw conflict();
      const file = { id: `file-${nextId++}`, name, eTag: `"${nextId}"`, content: JSON.parse(await options.body.text()) };
      files.set(file.id, file);
      return json({ id: file.id, name: file.name, eTag: file.eTag });
    }
    const item = path.match(/^\/me\/drive\/items\/([^/]+)(?:\/content)?$/);
    if (item && options.method === 'DELETE') {
      if (deleteFailure) throw new Error(deleteFailure);
      const file = files.get(decodeURIComponent(item[1]));
      assert.equal(options.headers['If-Match'], file.eTag);
      files.delete(file.id);
      return new Response(null, { status: 204 });
    }
    if (item && path.endsWith('/content')) return json(files.get(decodeURIComponent(item[1])).content);
    throw new Error(`Unexpected Graph request: ${path}`);
  };
  return {
    files,
    failDelete: () => { deleteFailure = 'Simulated delete failure'; },
    collideOnCommit: () => { collideAtCommit = true; },
  };
}

test('list creation rejects missing or renamed required field', async () => {
  await assert.rejects(createList({ fields: [] }), /fixed date-time/);
  await assert.rejects(createList({ fields: [{ ...field, label: 'Changed' }] }), /fixed date-time/);
});

test('list edits preserve entry values and entry edits can fill current fields or remove retired values', async (t) => {
  const originalList = {
    id: 'journal',
    fields: [
      field,
      { id: 'notes', label: 'Notes', type: 'text', multiple: false },
      { id: 'mood', label: 'Mood', type: 'text', multiple: false },
    ],
  };
  fakeDrive(originalList);
  t.after(() => mock.restoreAll());
  const created = await createEntry(originalList, {
    'date-time': '2026-12-31T10:00:00Z',
    notes: 'Original notes',
    mood: 'Calm',
  }, {});
  const updated = await updateList('journal', {
    name: 'Journal',
    description: '',
    fields: [
      field,
      { id: 'notes', label: 'Reflection', type: 'text', multiple: false },
      { id: 'rating', label: 'Rating', type: 'number', multiple: false },
    ],
  });
  assert.deepEqual(updated.fields.map(({ id, label }) => ({ id, label })), [
    { id: 'date-time', label: 'date-time' },
    { id: 'notes', label: 'Reflection' },
    { id: 'rating', label: 'Rating' },
  ]);
  assert.equal((await loadEntries(updated))[0].values.mood, created.values.mood);

  const [entry] = await loadEntries(updated);
  await assert.rejects(updateEntry(updated, entry, {
    'date-time': entry.values['date-time'],
    notes: 'Changed notes',
    unknown: 'Not on the list',
  }), /current list/);
  await updateEntry(updated, entry, {
    'date-time': entry.values['date-time'],
    notes: 'Changed notes',
    rating: 5,
  }, {}, ['mood']);

  const [edited] = await loadEntries(updated);
  assert.equal(edited.id, created.id);
  assert.equal(edited.values.notes, 'Changed notes');
  assert.equal(edited.values.rating, 5);
  assert.equal(Object.hasOwn(edited.values, 'mood'), false);
});

test('list edits cannot rename or remove the fixed date-time field or change existing types', async (t) => {
  fakeDrive();
  t.after(() => mock.restoreAll());
  const updateFields = (fields) => updateList('journal', { name: 'Journal', description: '', fields });
  await assert.rejects(updateFields([{ ...field, label: 'When' }]), /fixed date-time/);
  await assert.rejects(updateFields([
    field,
    { id: 'photo', label: 'Photo', type: 'text', multiple: false },
  ]), /types cannot be changed/);
});

test('entry creation uses sortable UTC names and never overwrites collisions', async (t) => {
  const drive = fakeDrive();
  t.after(() => mock.restoreAll());
  const time = '2026-12-31T10:00:00.000Z';
  await createEntry(list, { 'date-time': time }, {});
  await createEntry(list, { 'date-time': time }, {});
  drive.collideOnCommit();
  await createEntry(list, { 'date-time': '2027-01-01T10:00:00.000Z' }, {});
  assert.deepEqual([...drive.files.values()].map((file) => file.name), [
    entryFileName(time), entryFileName(time, 2), entryFileName('2027-01-01T10:00:00.000Z', 2),
  ]);
  const entries = await loadEntries(list);
  assert.equal(entries.length, 3);
  assert.equal(entries[0].values['date-time'], '2027-01-01T10:00:00.000Z');
  assert.equal(new Set(entries.map((entry) => entry.id)).size, 3);
});

test('the untouched date-time defaults to the entry creation instant', async (t) => {
  const drive = fakeDrive();
  t.after(() => mock.restoreAll());
  const entry = await createEntry(list, {}, {});
  assert.equal(entry.values['date-time'], entry.createdAt);
  assert.equal([...drive.files.values()][0].name, entryFileName(entry.createdAt));
});

test('duration entries are stored as normalized HH:MM:SS.mmm strings', async (t) => {
  const drive = fakeDrive();
  t.after(() => mock.restoreAll());
  const durationList = {
    ...list,
    fields: [field, { id: 'elapsed', label: 'Elapsed', type: 'duration', multiple: false }],
  };
  await createEntry(durationList, { 'date-time': '2027-01-01T10:00:00Z', elapsed: '1:02:03.5' }, {});
  const [entry] = await loadEntries(durationList);
  assert.equal(entry.values.elapsed, '01:02:03.500');
});

test('quantity entries preserve their numeric value and selected unit', async (t) => {
  const drive = fakeDrive();
  t.after(() => mock.restoreAll());
  const quantityList = {
    ...list,
    fields: [
      field,
      { id: 'distance', label: 'Distance', type: 'quantity', measure: 'length', unit: 'km', multiple: false },
    ],
  };
  await createEntry(quantityList, {
    'date-time': '2027-01-01T10:00:00Z',
    distance: { value: 12.5, unit: 'mi' },
  }, {});
  const [entry] = await loadEntries(quantityList);
  assert.deepEqual(entry.values.distance, { value: 12.5, unit: 'mi' });
});

test('double-digit collision suffixes remain readable', async (t) => {
  const drive = fakeDrive();
  t.after(() => mock.restoreAll());
  const time = '2026-12-31T10:00:00Z';
  for (let count = 0; count < 10; count += 1) await createEntry(list, { 'date-time': time }, {});
  assert.ok([...drive.files.values()].some((file) => file.name === entryFileName(time, 10)));
  assert.equal((await loadEntries(list)).length, 10);
});

test('editing date-time preserves entry identity and attachments', async (t) => {
  const drive = fakeDrive();
  t.after(() => mock.restoreAll());
  await createEntry(list, { 'date-time': '2026-12-31T10:00:00Z' }, {});
  const original = [...drive.files.values()][0];
  original.content.values.photo = { id: 'photo-id', name: 'photo.jpg' };
  const [entry] = await loadEntries(list);
  await updateEntryDateTime(list, entry, '2027-01-01T12:00:00+02:00');
  const [updated] = [...drive.files.values()];
  assert.equal(drive.files.size, 1);
  assert.equal(updated.name, entryFileName('2027-01-01T10:00:00Z'));
  assert.equal(updated.content.id, entry.id);
  assert.deepEqual(updated.content.values.photo, { id: 'photo-id', name: 'photo.jpg' });
});

test('failed cleanup reports duplicates without deleting either copy', async (t) => {
  const drive = fakeDrive();
  t.after(() => mock.restoreAll());
  await createEntry(list, { 'date-time': '2026-12-31T10:00:00Z' }, {});
  const [entry] = await loadEntries(list);
  drive.failDelete();
  await assert.rejects(updateEntryDateTime(list, entry, '2027-01-01T10:00:00Z'), /Both copies may appear/);
  assert.equal(drive.files.size, 2);
});
