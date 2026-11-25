function parts(value: Date, timeZone: string) {
  const result = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const p = Object.fromEntries(result.map((item) => [item.type, item.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export function businessDate(value: string, timeZone: string) {
  return parts(new Date(value), timeZone).slice(0, 10);
}
export function businessLocal(value: string, timeZone: string) {
  return parts(new Date(value), timeZone);
}
export function businessInstant(value: string, timeZone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
    throw new Error('Choose a complete local date and time');
  const naive = new Date(value + 'Z').getTime();
  if (!Number.isFinite(naive)) throw new Error('Invalid date and time');
  const candidates = new Set<number>();
  for (const shift of [-86400000, 0, 86400000]) {
    const sample = naive + shift;
    const offset =
      new Date(parts(new Date(sample), timeZone) + 'Z').getTime() - sample;
    const candidate = naive - offset;
    if (parts(new Date(candidate), timeZone) === value)
      candidates.add(candidate);
  }
  if (candidates.size !== 1)
    throw new Error(
      'This local time is missing or ambiguous in the business timezone. Choose a different time.',
    );
  return new Date([...candidates][0]).toISOString();
}
export function crmDate(value: string | null | undefined, timeZone: string) {
  return value
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone,
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      }).format(new Date(value))
    : 'Not scheduled';
}
