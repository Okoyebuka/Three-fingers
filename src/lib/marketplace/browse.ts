export type BrowseSort = "newest" | "price_asc" | "price_desc" | "popular";
export type BrowseStatus = "published" | "sold";

export type BrowseInput = {
  q?: string;
  category?: "" | "digital" | "handmade";
  location?: string;
  minKobo?: number | null;
  maxKobo?: number | null;
  sort?: BrowseSort;
  status?: BrowseStatus;
  cursor?: string | null;
  limit?: number;
};

export function encodeCursor(sort: BrowseSort, primary: string, id: string): string {
  return `v1|${sort}|${primary}|${id}`;
}

export function buildBrowseQuery(input: BrowseInput): { text: string; params: unknown[] } {
  const sort: BrowseSort = input.sort ?? "newest";
  const status: BrowseStatus = input.status ?? "published";
  const limit = Math.min(24, Math.max(1, input.limit ?? 8));
  const params: unknown[] = [status];
  const where = ["a.status = $1"];

  if (input.category === "digital" || input.category === "handmade") {
    params.push(input.category);
    where.push(`c.slug = $${params.length}`);
  }
  if (input.location && input.location.trim()) {
    params.push(input.location.trim());
    where.push(`a.location = $${params.length}`);
  }
  if (input.minKobo != null && Number.isInteger(input.minKobo)) {
    params.push(input.minKobo);
    where.push(`a.price_kobo >= $${params.length}`);
  }
  if (input.maxKobo != null && Number.isInteger(input.maxKobo)) {
    params.push(input.maxKobo);
    where.push(`a.price_kobo <= $${params.length}`);
  }
  const q = (input.q ?? "").trim().slice(0, 80);
  if (q) {
    params.push(`%${q.replace(/[%_\\]/g, "")}%`);
    const n = params.length;
    where.push(
      `(a.title ilike $${n} or a.description ilike $${n} or p.display_name ilike $${n} or p.username ilike $${n})`,
    );
  }

  const cursor = parseCursor(input.cursor ?? null, sort);
  if (cursor) {
    if (sort === "newest") {
      params.push(cursor.primary, cursor.id);
      where.push(`(a.created_at, a.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
    } else if (sort === "price_asc") {
      params.push(Number(cursor.primary), cursor.id);
      where.push(`(a.price_kobo, a.id) > ($${params.length - 1}::bigint, $${params.length})`);
    } else if (sort === "price_desc") {
      params.push(Number(cursor.primary), cursor.id);
      where.push(`(a.price_kobo, a.id) < ($${params.length - 1}::bigint, $${params.length})`);
    } else {
      params.push(Number(cursor.primary), cursor.id);
      where.push(
        `((select count(*)::int from favorites f where f.artwork_id = a.id), a.id) < ($${params.length - 1}::int, $${params.length})`,
      );
    }
  }

  let order = "a.created_at desc, a.id desc";
  if (sort === "price_asc") order = "a.price_kobo asc, a.id asc";
  if (sort === "price_desc") order = "a.price_kobo desc, a.id desc";
  if (sort === "popular") {
    order =
      "(select count(*)::int from favorites f where f.artwork_id = a.id) desc, a.id desc";
  }

  params.push(limit);
  const text = `
    select a.id, a.title, a.price_kobo, c.slug as category, a.location,
      p.display_name as seller_name, p.user_id as seller_id, p.is_sample,
      a.status, a.image_url,
      to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at,
      (select count(*)::int from favorites f where f.artwork_id = a.id) as fav_count
    from artworks a
    join profiles p on p.user_id = a.seller_id
    join categories c on c.id = a.category_id
    where ${where.join(" and ")}
    order by ${order}
    limit $${params.length}
  `;
  return { text, params };
}

function parseCursor(
  cursor: string | null,
  sort: BrowseSort,
): { primary: string; id: string } | null {
  if (!cursor) return null;
  const parts = cursor.split("|");
  if (parts.length !== 4 || parts[0] !== "v1" || parts[1] !== sort) return null;
  if (!parts[2] || !parts[3]) return null;
  return { primary: parts[2], id: parts[3] };
}

export function nextCursor(
  sort: BrowseSort,
  row: { id: string; created_at: string; price_kobo: number; fav_count: number },
): string {
  if (sort === "price_asc" || sort === "price_desc") {
    return encodeCursor(sort, String(row.price_kobo), row.id);
  }
  if (sort === "popular") return encodeCursor(sort, String(row.fav_count), row.id);
  return encodeCursor(sort, row.created_at, row.id);
}
