const intFmt = new Intl.NumberFormat('en-US');

export function fmtInt(n: number): string {
  return intFmt.format(Math.round(n));
}

/** Cents to dollars: 1234 -> "$12.34", fractions of a cent kept to two decimals of a dollar. */
export function fmtCents(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function fmtPct(part: number, whole: number): string {
  if (!whole) return '0%';
  return `${Math.round((part / whole) * 100)}%`;
}

export function fmtRatio(x: number): string {
  return `${Math.round(x * 100)}%`;
}

/** Short age: "40 min", "5 h", "3 d". */
export function fmtAge(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} d`;
}

export function fmtDateTime(d: Date): string {
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function hoursSince(d: Date, now = Date.now()): number {
  return (now - d.getTime()) / 3_600_000;
}
