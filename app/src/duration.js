export function parseDuration(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,}):([0-5]\d):([0-5]\d)(?:\.(\d{1,3}))?$/.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const milliseconds = match[4] ? Number(match[4].padEnd(3, '0')) : 0;
  if (!Number.isSafeInteger(hours) || hours > 999999) return null;

  const totalMilliseconds = (((hours * 60) + minutes) * 60 + seconds) * 1000 + milliseconds;
  return Number.isSafeInteger(totalMilliseconds) ? totalMilliseconds : null;
}

export function formatDuration(value) {
  if (typeof value !== 'string') return null;
  const totalMilliseconds = parseDuration(value);
  if (totalMilliseconds === null) return null;

  let remaining = totalMilliseconds;
  const hours = Math.floor(remaining / 3600000);
  remaining %= 3600000;
  const minutes = Math.floor(remaining / 60000);
  remaining %= 60000;
  const seconds = Math.floor(remaining / 1000);
  const milliseconds = remaining % 1000;
  const base = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return milliseconds ? `${base}.${String(milliseconds).padStart(3, '0')}` : base;
}

export function formatDurationParts(hours, minutes, seconds, milliseconds) {
  const parts = [hours, minutes, seconds, milliseconds];
  if (!parts.every((part) => typeof part === 'string' && /^\d*$/.test(part))) return null;

  const [hoursValue, minutesValue, secondsValue, millisecondsValue] = parts.map((part) => Number(part || 0));
  if (hoursValue > 999999 || minutesValue > 59 || secondsValue > 59 || millisecondsValue > 999) return null;

  const clock = `${hoursValue}:${String(minutesValue).padStart(2, '0')}:${String(secondsValue).padStart(2, '0')}`;
  return formatDuration(`${clock}.${String(millisecondsValue).padStart(3, '0')}`);
}
