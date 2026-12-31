export const dateTimeFieldId = 'date-time';

export function defaultDateTimeField() {
  return { id: dateTimeFieldId, label: 'date-time', type: 'date-time', multiple: false };
}

export function entryDateTime(value) {
  const date = new Date(value);
  if (typeof value !== 'string' || Number.isNaN(date.getTime())) {
    throw new Error('date-time must be a valid date and time.');
  }
  const utc = date.toISOString();
  if (!/^\d{4}-\d{2}-\d{2}T/.test(utc)) throw new Error('date-time must use a four-digit year.');
  return utc;
}

export function entryFileName(value, suffix = 1) {
  const timestamp = entryDateTime(value).replaceAll(':', '-');
  return `${timestamp}${suffix > 1 ? `~${suffix}` : ''}.json`;
}

export function localDateTimeInput(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 23);
}
