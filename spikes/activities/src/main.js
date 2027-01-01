import './style.css';

const STORAGE_KEY = 'little-things.activities.v1';

function formatDuration(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,}):([0-5]\d):([0-5]\d)(?:\.(\d{1,3}))?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const milliseconds = match[4] ? Number(match[4].padEnd(3, '0')) : 0;
  if (!Number.isSafeInteger(hours)) return null;
  const base = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return milliseconds ? `${base}.${String(milliseconds).padStart(3, '0')}` : base;
}

function durationMilliseconds(value) {
  const formatted = formatDuration(value);
  if (!formatted) return NaN;
  const [clock, fraction = ''] = formatted.split('.');
  const [hours, minutes, seconds] = clock.split(':').map(Number);
  return (((hours * 60) + minutes) * 60 + seconds) * 1000 + Number(fraction.padEnd(3, '0')) * (fraction ? 1 : 0);
}

const icons = { rowing: '🚣', running: '🏃', journal: '✦' };

const seed = {
  version: 1,
  activities: [
    {
      id: 'rowing', name: 'Rowing', tags: ['sport', 'endurance'], icon: 'rowing',
      fields: [
        { id: 'distance', name: 'Distance', type: 'number', unit: 'km', required: false },
        { id: 'average-bpm', name: 'Average BPM', type: 'number', unit: 'bpm', required: false },
      ],
      goal: { fieldId: 'distance', period: 'week', target: 20 },
      rules: [{ id: 'rowing-min', expression: 'duration >= 00:05:00' }],
    },
    {
      id: 'running', name: 'Running', tags: ['sport', 'cardio'], icon: 'running',
      fields: [{ id: 'distance', name: 'Distance', type: 'number', unit: 'km', required: false }],
      goal: { fieldId: 'distance', period: 'week', target: 15 },
      rules: [{ id: 'running-duration', expression: 'duration >= 00:10:00' }],
    },
    {
      id: 'journal', name: 'Journal', tags: ['reflection'], icon: 'journal',
      fields: [{ id: 'mood', name: 'Mood', type: 'text', unit: '', required: false }],
      goal: null,
      rules: [],
    },
  ],
  sessions: [
    { id: 's1', activityId: 'rowing', date: localDate(-1), time: '07:30', duration: '00:42:00', values: { distance: 8.5, 'average-bpm': 132 }, note: 'Steady and smooth.' },
    { id: 's2', activityId: 'running', date: localDate(-2), time: '18:10', duration: '00:35:00', values: { distance: 6.2 }, note: '' },
    { id: 's3', activityId: 'rowing', date: localDate(-4), time: '06:45', duration: '00:24:00', values: { distance: 5.1, 'average-bpm': 128 }, note: '' },
    { id: 's4', activityId: 'journal', date: localDate(0), time: '21:15', duration: '00:12:00', values: { mood: 'Calm' }, note: 'A quiet end to the day.' },
  ],
};

function localDate(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function loadData() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return structuredClone(seed);
  }
  try { return JSON.parse(stored); } catch { return structuredClone(seed); }
}

let data = loadData();

const elements = {
  activityGrid: document.querySelector('#activity-grid'),
  recentSessions: document.querySelector('#recent-sessions'),
  activityCount: document.querySelector('#activity-count'),
  weekCount: document.querySelector('#week-count'),
  goalCount: document.querySelector('#goal-count'),
  search: document.querySelector('#activity-search'),
  activityDialog: document.querySelector('#activity-dialog'),
  activityForm: document.querySelector('#activity-form'),
  activityDialogTitle: document.querySelector('#activity-dialog-title'),
  activityId: document.querySelector('#activity-id'),
  activityName: document.querySelector('#activity-name'),
  activityTags: document.querySelector('#activity-tags'),
  fieldName: document.querySelector('#field-name'),
  fieldType: document.querySelector('#field-type'),
  fieldUnit: document.querySelector('#field-unit'),
  fieldRequired: document.querySelector('#field-required'),
  goalField: document.querySelector('#goal-field'),
  goalTarget: document.querySelector('#goal-target'),
  activityRule: document.querySelector('#activity-rule'),
  sessionDialog: document.querySelector('#session-dialog'),
  sessionDialogTitle: document.querySelector('#session-dialog-title'),
  sessionForm: document.querySelector('#session-form'),
  sessionId: document.querySelector('#session-id'),
  sessionActivity: document.querySelector('#session-activity'),
  sessionDate: document.querySelector('#session-date'),
  sessionTime: document.querySelector('#session-time'),
  sessionDuration: document.querySelector('#session-duration'),
  customFields: document.querySelector('#custom-fields'),
  sessionNote: document.querySelector('#session-note'),
  rulePreview: document.querySelector('#rule-preview'),
  toast: document.querySelector('#toast'),
};

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function escapeHtml(value) {
  const node = document.createElement('span');
  node.textContent = String(value ?? '');
  return node.innerHTML;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => elements.toast.classList.remove('show'), 2200);
}

function mondayOf(date = new Date()) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay();
  copy.setDate(copy.getDate() - (day === 0 ? 6 : day - 1));
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function inCurrentWeek(dateString) {
  const date = new Date(`${dateString}T00:00:00`);
  const monday = mondayOf();
  const nextMonday = new Date(monday);
  nextMonday.setDate(nextMonday.getDate() + 7);
  return date >= monday && date < nextMonday;
}

function sessionsForActivity(activityId) {
  return data.sessions.filter(session => session.activityId === activityId);
}

function goalProgress(activity) {
  if (!activity.goal) return null;
  const field = activity.fields.find(item => item.id === activity.goal.fieldId);
  if (!field) return null;
  const values = sessionsForActivity(activity.id)
    .filter(session => activity.goal.period === 'week' ? inCurrentWeek(session.date) : session.date === localDate())
    .map(session => Number(session.values[field.id]));
  const value = values.filter(Number.isFinite).reduce((sum, item) => sum + item, 0);
  return { value, target: activity.goal.target, field };
}

function renderActivities() {
  const query = elements.search.value.trim().toLowerCase();
  const activities = data.activities.filter(activity =>
    !query || activity.name.toLowerCase().includes(query) || activity.tags.some(tag => tag.toLowerCase().includes(query))
  );
  if (!activities.length) {
    elements.activityGrid.innerHTML = '<div class="empty-card"><p>No activities match this view.</p></div>';
  } else {
    elements.activityGrid.innerHTML = activities.map(activity => {
      const progress = goalProgress(activity);
      const latest = sessionsForActivity(activity.id).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`))[0];
      const percent = progress ? Math.min(100, Math.round((progress.value / progress.target) * 100)) : 0;
      const goalMarkup = progress ? `
        <div class="goal-strip">
          <span class="goal-label">This week · ${escapeHtml(progress.field.name)}</span>
          <span class="goal-value">${progress.value} / ${progress.target} ${escapeHtml(progress.field.unit)}</span>
          <div class="progress-track"><div class="progress-bar" style="width:${percent}%"></div></div>
        </div>` : '<div class="goal-strip"><span class="goal-label">No goal configured</span></div>';
      const fieldNames = activity.fields.map(field => `${field.name}${field.unit ? ` (${field.unit})` : ''}`).join(' · ');
      return `<article class="activity-card">
        <div class="activity-card-head">
          <span class="activity-icon" aria-hidden="true">${icons[activity.icon] || '○'}</span>
          <div class="activity-actions">
            <button class="icon-button" type="button" data-edit-activity="${activity.id}" aria-label="Edit ${escapeHtml(activity.name)}">⋯</button>
          </div>
        </div>
        <div class="activity-content">
          <h3>${escapeHtml(activity.name)}</h3>
          <div class="tag-list">${activity.tags.map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}</div>
          <p class="field-summary">${escapeHtml(fieldNames || 'No custom fields')}</p>
        </div>
        ${goalMarkup}
        <div class="card-footer">
          <span>${latest ? `Last: ${formatDate(latest.date)}` : 'No sessions yet'}</span>
          <button class="text-button" type="button" data-log-activity="${activity.id}">Log session →</button>
        </div>
      </article>`;
    }).join('');
  }
  elements.activityCount.textContent = data.activities.length;
}

function formatDate(dateString) {
  return new Date(`${dateString}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function evaluateRule(expression, session) {
  const match = expression.match(/^([a-z-]+)\s*(>=|<=|>|<|=)\s*(-?\d[\d:.]*)(?:\s*([a-zA-Z]+))?$/);
  if (!match) return 'unevaluated';
  const [, fieldKey, operator, rawValue, unit] = match;
  let actual;
  const field = fieldKey === 'duration'
    ? null
    : data.activities.find(activity => activity.id === session.activityId)?.fields.find(item => item.id === fieldKey);
  if (fieldKey === 'duration') actual = durationMilliseconds(session.duration);
  else actual = field?.type === 'duration' ? durationMilliseconds(session.values[fieldKey]) : Number(session.values[fieldKey]);
  const expected = fieldKey === 'duration' || field?.type === 'duration'
    ? durationMilliseconds(rawValue)
    : Number(rawValue);
  if (!Number.isFinite(actual)) return 'unevaluated';
  if (unit && fieldKey !== 'duration') {
    const field = data.activities.find(activity => activity.id === session.activityId)?.fields.find(item => item.id === fieldKey);
    if (field?.unit && field.unit.toLowerCase() !== unit.toLowerCase()) return 'unevaluated';
  }
  const passed = operator === '>=' ? actual >= expected : operator === '<=' ? actual <= expected : operator === '>' ? actual > expected : operator === '<' ? actual < expected : actual === expected;
  return passed ? 'pass' : 'warn';
}

function renderSessions() {
  const sessions = [...data.sessions].sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)).slice(0, 8);
  if (!sessions.length) {
    elements.recentSessions.innerHTML = '<div class="empty-card"><p>No sessions logged yet.</p></div>';
  } else {
    elements.recentSessions.innerHTML = sessions.map(session => {
      const activity = data.activities.find(item => item.id === session.activityId);
      if (!activity) return '';
      const ruleStatus = activity.rules?.length ? activity.rules.map(rule => evaluateRule(rule.expression, session)).includes('warn') ? 'warn' : activity.rules.map(rule => evaluateRule(rule.expression, session)).includes('unevaluated') ? 'unevaluated' : 'pass' : 'unevaluated';
      const ruleLabel = ruleStatus === 'pass' ? 'Rules pass' : ruleStatus === 'warn' ? 'Rule warning' : 'No rule';
      const date = new Date(`${session.date}T12:00:00`);
      const custom = activity.fields.map(field => {
        const value = session.values[field.id];
        return value === undefined || value === '' ? null : `${field.name}: ${value}${field.unit ? ` ${escapeHtml(field.unit)}` : ''}`;
      }).filter(Boolean).join(' · ');
      return `<article class="session-row">
        <div class="session-date"><span><strong>${date.getDate()}</strong>${date.toLocaleDateString(undefined, { month: 'short' })}</span></div>
        <div class="session-main"><h3>${escapeHtml(activity.name)}</h3><p>${escapeHtml(session.note || custom || 'No details')}</p></div>
        <div class="session-value">${escapeHtml(formatDuration(session.duration) || session.duration)}</div>
        <span class="rule-badge ${ruleStatus}">${ruleLabel}</span>
        <div class="session-actions"><button class="icon-button" type="button" data-edit-session="${session.id}" aria-label="Edit session">⋯</button></div>
      </article>`;
    }).join('');
  }
  const weekSessions = data.sessions.filter(session => inCurrentWeek(session.date));
  elements.weekCount.textContent = weekSessions.length;
  const goals = data.activities.map(goalProgress).filter(Boolean);
  const met = goals.filter(goal => goal.value >= goal.target).length;
  elements.goalCount.textContent = `${met} / ${goals.length}`;
}

function render() {
  renderActivities();
  renderSessions();
}

function openActivityDialog(activityId) {
  const activity = activityId ? data.activities.find(item => item.id === activityId) : null;
  elements.activityDialogTitle.textContent = activity ? 'Edit activity' : 'New activity';
  elements.activityId.value = activity?.id || '';
  elements.activityName.value = activity?.name || '';
  elements.activityTags.value = activity?.tags.join(', ') || '';
  elements.fieldName.value = '';
  elements.fieldType.value = 'number';
  elements.fieldUnit.value = '';
  elements.fieldRequired.checked = false;
  document.querySelector('#field-unit-row').hidden = false;
  elements.activityRule.value = activity?.rules?.[0]?.expression || '';
  const selectableFields = [...(activity?.fields || [])];
  elements.goalField.innerHTML = '<option value="">No goal</option>' + selectableFields
    .filter(field => field.type === 'number' || field.type === 'duration')
    .map(field => `<option value="${field.id}">${escapeHtml(field.name)}${field.unit ? ` (${escapeHtml(field.unit)})` : ''}</option>`)
    .join('');
  elements.goalField.value = activity?.goal?.fieldId || '';
  elements.goalTarget.value = activity?.goal?.target ?? '';
  elements.activityDialog.showModal();
}

function openSessionDialog(sessionId, preferredActivityId) {
  if (!data.activities.length) {
    showToast('Create an activity before logging a session.');
    openActivityDialog();
    return;
  }
  elements.sessionId.value = sessionId || '';
  elements.sessionActivity.innerHTML = data.activities.map(activity => `<option value="${activity.id}">${escapeHtml(activity.name)}</option>`).join('');
  const session = sessionId ? data.sessions.find(item => item.id === sessionId) : null;
  const activityId = session?.activityId || preferredActivityId || data.activities[0]?.id;
  elements.sessionActivity.value = activityId;
  elements.sessionDate.value = session?.date || localDate();
  elements.sessionTime.value = session?.time || new Date().toTimeString().slice(0, 5);
  elements.sessionDuration.value = session?.duration ?? '';
  elements.sessionNote.value = session?.note || '';
  renderCustomFields(session?.values || {});
  elements.sessionDialogTitle.textContent = session ? 'Edit session' : 'Log activity';
  elements.sessionDialog.showModal();
  updateRulePreview();
}

function renderCustomFields(values) {
  const activity = data.activities.find(item => item.id === elements.sessionActivity.value);
  if (!activity) { elements.customFields.innerHTML = ''; return; }
  elements.customFields.innerHTML = activity.fields.map(field => {
    const value = values[field.id] ?? '';
    const inputType = field.type === 'number' ? 'number' : field.type === 'datetime' ? 'datetime-local' : field.type === 'boolean' ? 'checkbox' : 'text';
    if (inputType === 'checkbox') {
      return `<label class="check-row"><input type="checkbox" data-field-id="${field.id}" ${value ? 'checked' : ''}><span>${escapeHtml(field.name)}${field.unit ? ` · ${escapeHtml(field.unit)}` : ''}</span></label>`;
    }
    const durationAttributes = field.type === 'duration' ? ' placeholder="00:30:00" pattern="[0-9]{1,}:[0-5][0-9]:[0-5][0-9](?:\\.[0-9]{1,3})?"' : '';
    return `<label class="field"><span>${escapeHtml(field.name)} ${field.unit ? `<small>${escapeHtml(field.unit)}</small>` : ''}</span><input type="${inputType}" data-field-id="${field.id}" value="${escapeHtml(value)}"${durationAttributes} ${field.required ? 'required' : ''}></label>`;
  }).join('');
}

function currentSessionFromForm() {
  const activity = data.activities.find(item => item.id === elements.sessionActivity.value);
  const values = {};
  elements.customFields.querySelectorAll('[data-field-id]').forEach(input => {
    const field = activity?.fields.find(item => item.id === input.dataset.fieldId);
    if (input.type === 'checkbox') values[input.dataset.fieldId] = input.checked;
    else if (field?.type === 'duration') values[input.dataset.fieldId] = input.value === '' ? '' : formatDuration(input.value);
    else if (field?.type === 'number') values[input.dataset.fieldId] = input.value === '' ? '' : Number(input.value);
    else values[input.dataset.fieldId] = input.value;
  });
  return {
    id: elements.sessionId.value,
    activityId: elements.sessionActivity.value,
    date: elements.sessionDate.value,
    time: elements.sessionTime.value,
    duration: formatDuration(elements.sessionDuration.value),
    values,
    note: elements.sessionNote.value.trim(),
  };
}

function updateRulePreview() {
  const session = currentSessionFromForm();
  const activity = data.activities.find(item => item.id === session.activityId);
  if (!activity?.rules?.length) {
    elements.rulePreview.innerHTML = 'No rules configured for this activity.';
    return;
  }
  const statuses = activity.rules.map(rule => {
    const status = evaluateRule(rule.expression, session);
    const label = status === 'pass' ? 'pass' : status === 'warn' ? 'warning' : 'unable to evaluate';
    return `<strong>${escapeHtml(rule.expression)}</strong>: ${label}`;
  });
  elements.rulePreview.innerHTML = statuses.join('<br>');
}

function deleteSession(sessionId) {
  data.sessions = data.sessions.filter(session => session.id !== sessionId);
  save(); render(); showToast('Session removed.');
}

function deleteActivity(activityId) {
  if (sessionsForActivity(activityId).length) {
    showToast('Remove this activity’s sessions before deleting it.');
    return;
  }
  data.activities = data.activities.filter(activity => activity.id !== activityId);
  save(); render(); showToast('Activity removed.');
}

function cryptoId(prefix) {
  return `${prefix}-${crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`}`;
}

elements.activityForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = elements.activityName.value.trim();
  if (!name) return;
  const id = elements.activityId.value;
  const existing = id ? data.activities.find(activity => activity.id === id) : null;
  const fieldName = elements.fieldName.value.trim();
  let fields = existing?.fields ? [...existing.fields] : [];
  if (fieldName) {
    const type = elements.fieldType.value;
    fields.push({ id: cryptoId('field'), name: fieldName, type, unit: type === 'duration' ? '' : elements.fieldUnit.value.trim(), required: elements.fieldRequired.checked });
  }
  const tags = elements.activityTags.value.split(',').map(tag => tag.trim()).filter(Boolean);
  const goalFieldId = elements.goalField.value;
  const goalTarget = Number(elements.goalTarget.value);
  const goal = goalFieldId && Number.isFinite(goalTarget) && goalTarget > 0
    ? { fieldId: goalFieldId, period: 'week', target: goalTarget }
    : null;
  const ruleExpression = elements.activityRule.value.trim();
  const rules = ruleExpression ? [{ id: cryptoId('rule'), expression: ruleExpression }] : [];
  if (existing) {
    Object.assign(existing, { name, tags, fields, goal, rules });
  } else {
    data.activities.push({ id: cryptoId('activity'), name, tags, icon: 'journal', fields, goal, rules });
  }
  save(); render(); elements.activityDialog.close(); showToast(existing ? 'Activity updated.' : 'Activity created.');
});

elements.sessionForm.addEventListener('submit', event => {
  event.preventDefault();
  const session = currentSessionFromForm();
  if (!session.activityId || !session.date || !session.time || !session.duration) return;
  if (session.id) {
    const index = data.sessions.findIndex(item => item.id === session.id);
    if (index >= 0) data.sessions[index] = session;
  } else {
    session.id = cryptoId('session');
    data.sessions.push(session);
  }
  save(); render(); elements.sessionDialog.close(); showToast('Session saved.');
});

document.querySelector('#add-activity').addEventListener('click', () => openActivityDialog());
document.querySelector('#add-session').addEventListener('click', () => openSessionDialog());
document.querySelector('#add-session-header').addEventListener('click', () => openSessionDialog());
elements.search.addEventListener('input', renderActivities);
elements.sessionActivity.addEventListener('change', () => { renderCustomFields({}); updateRulePreview(); });
elements.fieldType.addEventListener('change', () => {
  document.querySelector('#field-unit-row').hidden = elements.fieldType.value === 'duration';
  if (elements.fieldType.value === 'duration') elements.fieldUnit.value = '';
});
[elements.sessionDuration, elements.sessionDate, elements.sessionTime].forEach(input => input.addEventListener('input', updateRulePreview));
elements.customFields.addEventListener('input', updateRulePreview);

document.addEventListener('click', event => {
  const close = event.target.closest('[data-close]');
  if (close) document.querySelector(`#${close.dataset.close}`).close();
  const editActivity = event.target.closest('[data-edit-activity]');
  if (editActivity) {
    const activity = data.activities.find(item => item.id === editActivity.dataset.editActivity);
    const remove = window.confirm(`Delete “${activity.name}”? Choose Cancel to edit.`);
    if (remove) deleteActivity(activity.id); else openActivityDialog(activity.id);
  }
  const logActivity = event.target.closest('[data-log-activity]');
  if (logActivity) openSessionDialog(null, logActivity.dataset.logActivity);
  const editSession = event.target.closest('[data-edit-session]');
  if (editSession) {
    const session = data.sessions.find(item => item.id === editSession.dataset.editSession);
    const remove = window.confirm('Delete this session? Choose Cancel to edit.');
    if (remove) deleteSession(session.id); else openSessionDialog(session.id);
  }
});

document.querySelector('#export-data').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'little-things-activities.json';
  anchor.click();
  URL.revokeObjectURL(url);
  showToast('Data exported.');
});

document.querySelector('#import-data').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported.activities) || !Array.isArray(imported.sessions)) throw new Error('The JSON document is missing activities or sessions.');
    data = { version: 1, ...imported };
    save(); render(); showToast('Data imported.');
  } catch (error) {
    showToast(error.message);
  }
  event.target.value = '';
});

document.querySelector('#reset-data').addEventListener('click', () => {
  if (!window.confirm('Reset the spike to the sample data?')) return;
  data = structuredClone(seed);
  save(); render(); showToast('Sample data restored.');
});

render();
