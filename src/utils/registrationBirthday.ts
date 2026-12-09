export function formatBirthday(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('.');
}
export function formatPickedBirthday(value: Date) {
  // Native pickers return local calendar dates; ISO conversion can shift the day.
  return `${String(value.getDate()).padStart(2, '0')}.${String(value.getMonth() + 1).padStart(2, '0')}.${value.getFullYear()}`;
}
export function birthdayPickerValue(value: string, now = new Date()) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (match) {
    const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
    if (date <= now && formatPickedBirthday(date) === value) return date;
  }
  return new Date(now.getFullYear() - 18, now.getMonth(), now.getDate());
}
export function registrationBirthday(value: string, now = new Date()): { iso: string; error: string } {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!match) return { iso: '', error: 'Enter your birthday as DD.MM.YYYY.' };
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso || parsed > now) return { iso: '', error: 'Enter a valid birthday.' };
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 18);
  if (parsed > cutoff) return { iso: '', error: 'You must be 18 or older to use @seen.' };
  return { iso, error: '' };
}
