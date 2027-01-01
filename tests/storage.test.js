import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDateTimeField, entryFileName } from '../app/src/entry-date.js';

let graph;
mock.module('../app/src/auth.js', { namedExports: { graphRequest: (...args) => graph(...args) } });
const { createEntry, createList, loadEntries, updateEntryDateTime, updateList } = await import('../app/src/storage.js');

const field = defaultDateTimeField();
const list = { id: 'journal', fields: [field, { id: 'photo', label: 'Photo', type: 'photo', multiple: false }] };

function fakeDrive() {
  const files = new Map();
  let nextId = 1;
  let deleteFailure;
  let collideAtCommit = false;
  let metadata = { ...list, name: 'Journal', description: '', schemaVersion: 1 };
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

test('list edits cannot remove or change the required field', async (t) => {
  fakeDrive();
  t.after(() => mock.restoreAll());
  await assert.rejects(updateList('journal', { name: 'Journal', description: '', fieldOrder: ['photo'] }), /only be reordered/);
  const updated = await updateList('journal', { name: 'Journal', description: '', fieldOrder: ['photo', 'date-time'] });
  assert.deepEqual(updated.fields[1], field);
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
