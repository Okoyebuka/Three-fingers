export async function q<T>(text: string, params: unknown[] = []): Promise<T[]> {
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  return sql.query<T>(text, params);
}

export function nid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail(error: string): Result<never> {
  return { ok: false, error };
}

const hits = new Map<string, { n: number; t: number }>();

export function limited(key: string, max = 12): boolean {
  const now = Date.now();
  const row = hits.get(key);
  if (!row || now - row.t > 60 * 60 * 1000) {
    hits.set(key, { n: 1, t: now });
    return false;
  }
  row.n += 1;
  return row.n > max;
}
