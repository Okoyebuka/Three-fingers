import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { buildBrowseQuery, nextCursor, type BrowseInput } from "./browse";
import { fail, limited, nid, num, ok, q, type Result } from "./db";
import { agreementText, nairaToKobo, purchaseBlock } from "./money";
import { CANCEL_SQL, CONFIRM_SQL, REFUND_SQL, RELEASE_EXPIRED_SQL, RESERVE_SQL } from "./trade-sql";
import type {
  ArtCard,
  ArtistCard,
  ArtworkDetail,
  HomeData,
  OrderReceipt,
  Profile,
  PublicConfig,
} from "./types";
import { BANKS, SEX_OPTIONS } from "./types";

type CardRow = {
  id: string;
  title: string;
  price_kobo: number;
  category: string;
  location: string;
  seller_name: string;
  seller_id: string;
  is_sample: boolean;
  status: string;
  image_url: string;
  created_at: string;
  fav_count: number;
};

const CARD_SELECT = `
  select a.id, a.title, a.price_kobo, c.slug as category, a.location,
    p.display_name as seller_name, p.user_id as seller_id, p.is_sample,
    a.status, a.image_url,
    to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at,
    (select count(*)::int from favorites f where f.artwork_id = a.id) as fav_count
  from artworks a
  join profiles p on p.user_id = a.seller_id
  join categories c on c.id = a.category_id
`;

function mapCard(row: CardRow): ArtCard {
  return {
    id: row.id,
    title: row.title,
    priceKobo: num(row.price_kobo),
    category: row.category,
    location: row.location,
    sellerName: row.seller_name,
    sellerId: row.seller_id,
    isSample: Boolean(row.is_sample),
    status: row.status,
    imageUrl: row.image_url,
    createdAt: row.created_at,
  };
}

function clip(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, max);
}

function nameOk(value: string): boolean {
  return /^[\p{L}][\p{L}\s'.-]{0,59}$/u.test(value);
}

async function loadConfig(): Promise<PublicConfig> {
  const rows = await q<{ key: string; value: string }>("select key, value from platform_settings");
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  return {
    feeKobo: 0,
    feeVersion: map.fee_version ?? "2026.3",
    minAge: num(map.min_age ?? 18),
    reviewRequired: map.require_artwork_review === "true",
    approvalRequired: map.require_seller_approval === "true",
    contactEmail: map.contact_email ?? "hello@threefingers.art",
    contactPhone: map.contact_phone ?? "",
    contactAddress: map.contact_address ?? "",
    lowValuePolicy: map.low_value_policy ?? "",
  };
}

async function audit(actor: string, action: string, target: string, detail: string) {
  await q(
    "insert into audit_logs (id, actor_id, action, target, detail) values ($1,$2,$3,$4,$5)",
    [nid("aud"), actor, action, target, detail.slice(0, 500)],
  );
}

type ProfileRow = {
  user_id: string;
  role: "buyer" | "seller";
  is_admin: boolean;
  username: string;
  first_name: string;
  last_name: string;
  display_name: string;
  age: number | null;
  sex: string | null;
  location: string;
  address: string | null;
  phone: string | null;
  bio: string | null;
  share_phone: boolean;
  seller_status: string;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_last4: string | null;
  is_sample: boolean;
};

async function readProfile(userId: string): Promise<Profile | null> {
  const rows = await q<ProfileRow>(
    `select user_id, role, is_admin, username, first_name, last_name, display_name,
      age, sex, location, address, phone, bio, share_phone, seller_status,
      bank_name, bank_account_name,
      case when bank_account_number is null or bank_account_number = '' then null
           else right(bank_account_number, 4) end as bank_last4,
      is_sample
     from profiles where user_id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    userId: row.user_id,
    role: row.role,
    isAdmin: Boolean(row.is_admin),
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    displayName: row.display_name,
    age: row.age == null ? null : num(row.age),
    sex: row.sex,
    location: row.location,
    address: row.address,
    phone: row.phone,
    bio: row.bio,
    sharePhone: Boolean(row.share_phone),
    sellerStatus: row.seller_status,
    bankName: row.bank_name,
    bankAccountName: row.bank_account_name,
    bankLast4: row.bank_last4,
    isSample: Boolean(row.is_sample),
    needsAgreement: false,
  };
}

function configuredAdminEmail(): string | null {
  const email = process.env.THREE_FINGERS_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

async function isConfiguredAdmin(userId: string): Promise<boolean> {
  const email = configuredAdminEmail();
  if (!email) return false;
  const rows = await q<{ id: string }>(
    'select id from "user" where id = $1 and lower(email) = $2 and "emailVerified" = true',
    [userId, email],
  );
  return rows.length > 0;
}

async function requireAdmin(userId: string): Promise<Profile> {
  // The server-side owner allowlist is authoritative. A stale or forged
  // profiles.is_admin flag alone must never grant access to the curator desk.
  if (!(await isConfiguredAdmin(userId))) {
    throw new Error("Administrator access is restricted to the configured owner account.");
  }
  const profile = await readProfile(userId);
  if (!profile?.isAdmin) throw new Error("Activate administrator access for the configured owner account.");
  return profile;
}

function imageOk(url: string): boolean {
  if (url.startsWith("/art/") && !url.includes("..") && url.length < 200) return true;
  if (!/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i.test(url)) return false;
  return url.length <= 1_200_000;
}

export type BuyerFields = {
  username: string;
  firstName: string;
  lastName: string;
  age: number;
  location: string;
  acceptedTerms: boolean;
};

export type SellerFields = BuyerFields & {
  address: string;
  phone: string;
  sex: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  acceptedAgreement: boolean;
  displayName: string;
};

function checkPerson(input: BuyerFields, minAge: number): string | null {
  if (input.acceptedTerms !== true) return "Accept the terms to continue.";
  const first = clip(input.firstName, 60);
  const last = clip(input.lastName, 60);
  if (!nameOk(first) || !nameOk(last)) return "Enter a first and last name.";
  const username = clip(input.username, 20).toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return "Usernames are 3–20 characters: letters, numbers, and underscores.";
  }
  const age = Number(input.age);
  if (!Number.isInteger(age) || age < minAge || age > 120) {
    return `You need to be at least ${minAge} to join.`;
  }
  const location = clip(input.location, 80);
  if (location.length < 2) return "Add your city or location.";
  return null;
}

function checkSeller(input: SellerFields): string | null {
  if (input.acceptedAgreement !== true) return "Accept the seller agreement to open a studio.";
  const address = clip(input.address, 200);
  if (address.length < 8) return "Add the address payouts and deliveries should use.";
  const digits = clip(input.phone, 20).replace(/[^\d]/g, "");
  if (digits.length < 10 || digits.length > 15) return "Enter a phone number we can use for orders.";
  if (!SEX_OPTIONS.includes(input.sex as (typeof SEX_OPTIONS)[number])) {
    return "Choose a sex option, including prefer not to say.";
  }
  if (!BANKS.includes(input.bankName as (typeof BANKS)[number]) && clip(input.bankName, 60).length < 2) {
    return "Choose your bank.";
  }
  if (!nameOk(clip(input.bankAccountName, 80)) && clip(input.bankAccountName, 80).length < 2) {
    return "Enter the bank account name.";
  }
  if (!/^\d{10}$/.test(clip(input.bankAccountNumber, 10))) {
    return "NUBAN account numbers are 10 digits. This checks the format only — a live bank enquiry is not connected.";
  }
  return null;
}

async function usernameTaken(username: string, userId: string): Promise<boolean> {
  const rows = await q<{ user_id: string }>(
    "select user_id from profiles where lower(username) = lower($1) and user_id <> $2",
    [username, userId],
  );
  return rows.length > 0;
}

export const getPublicConfig = createServerFn({ method: "GET" }).handler(async () => loadConfig());

export const getHome = createServerFn({ method: "GET" }).handler(async (): Promise<HomeData> => {
  await q(RELEASE_EXPIRED_SQL);
  const config = await loadConfig();
  const [featured, digital, handmade, recent, artists, statsRows] = await Promise.all([
    q<CardRow>(`${CARD_SELECT} where a.status = 'published' and a.featured = true order by a.created_at desc limit 3`),
    q<CardRow>(`${CARD_SELECT} where a.status = 'published' and c.slug = 'digital' order by a.created_at desc limit 4`),
    q<CardRow>(`${CARD_SELECT} where a.status = 'published' and c.slug = 'handmade' order by a.created_at desc limit 4`),
    q<CardRow>(`${CARD_SELECT} where a.status = 'published' order by a.created_at desc limit 4`),
    q<{
      user_id: string;
      display_name: string;
      location: string;
      bio: string | null;
      is_sample: boolean;
      username: string;
      image_url: string | null;
      works: number;
    }>(
      `select p.user_id, p.display_name, p.location, p.bio, p.is_sample, p.username,
        (select a.image_url from artworks a where a.seller_id = p.user_id and a.status in ('published','sold') order by a.created_at desc limit 1) as image_url,
        (select count(*)::int from artworks a where a.seller_id = p.user_id and a.status in ('published','sold')) as works
       from profiles p
       where p.role = 'seller' and p.seller_status = 'approved'
         and exists (select 1 from artworks a where a.seller_id = p.user_id and a.status = 'published')
       order by p.is_sample asc, p.created_at desc
       limit 8`,
    ),
    q<{ sales: number; published: number; sold: number; sellers: number; categories: number; volume: number }>(
      `select
        (select count(*)::int from orders where status = 'paid') as sales,
        (select count(*)::int from artworks where status = 'published') as published,
        (select count(*)::int from artworks where status = 'sold') as sold,
        (select count(*)::int from profiles where role = 'seller' and seller_status = 'approved') as sellers,
        (select count(*)::int from categories) as categories,
        (select coalesce(sum(gross_kobo), 0)::bigint from orders where status = 'paid') as volume`,
    ),
  ]);
  const stats = statsRows[0];
  const artistCards: ArtistCard[] = artists.map((row) => ({
    userId: row.user_id,
    displayName: row.display_name,
    location: row.location,
    bio: row.bio ?? "",
    isSample: Boolean(row.is_sample),
    username: row.username,
    imageUrl: row.image_url,
    works: num(row.works),
  }));
  return {
    config,
    featured: featured.map(mapCard),
    digital: digital.map(mapCard),
    handmade: handmade.map(mapCard),
    recent: recent.map(mapCard),
    artists: artistCards,
    stats: {
      sales: num(stats?.sales),
      published: num(stats?.published),
      sold: num(stats?.sold),
      sellers: num(stats?.sellers),
      categories: num(stats?.categories),
      volumeKobo: num(stats?.volume),
    },
  };
});

export const browseArt = createServerFn({ method: "GET" })
  .validator((input: BrowseInput) => input ?? {})
  .handler(async ({ data }) => {
    await q(RELEASE_EXPIRED_SQL);
    const sort = data.sort ?? "newest";
    const built = buildBrowseQuery(data);
    const rows = await q<CardRow>(built.text, built.params);
    const limit = Math.min(24, Math.max(1, data.limit ?? 8));
    const last = rows[rows.length - 1];
    return {
      items: rows.map(mapCard),
      nextCursor: rows.length === limit && last ? nextCursor(sort, last) : null,
    };
  });

export const listLocations = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await q<{ location: string }>(
    `select distinct location from artworks where status in ('published','sold') and location <> '' order by location`,
  );
  return rows.map((row) => row.location);
});

export const getArtwork = createServerFn({ method: "GET" })
  .validator((id: string) => clip(id, 80))
  .handler(async ({ data: id }): Promise<Result<ArtworkDetail>> => {
    await q(RELEASE_EXPIRED_SQL);
    const rows = await q<
      CardRow & {
        description: string;
        dimensions: string | null;
        medium: string | null;
        creation_year: number | null;
        availability: string | null;
        phone: string | null;
        bio: string | null;
        username: string;
        seller_status: string;
        featured: boolean;
      }
    >(
      `select a.id, a.title, a.price_kobo, c.slug as category, a.location,
        p.display_name as seller_name, p.user_id as seller_id, p.is_sample,
        a.status, a.image_url, a.description, a.dimensions, a.medium, a.creation_year,
        a.availability, a.featured,
        case when p.share_phone then p.phone else null end as phone,
        p.bio, p.username, p.seller_status,
        to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at,
        (select count(*)::int from favorites f where f.artwork_id = a.id) as fav_count
       from artworks a
       join profiles p on p.user_id = a.seller_id
       join categories c on c.id = a.category_id
       where a.id = $1 and a.status in ('published','reserved','sold')`,
      [id],
    );
    const row = rows[0];
    if (!row) return fail("That work is not on the wall.");
    const images = await q<{ url: string }>(
      "select url from artwork_images where artwork_id = $1 order by sort_order, id",
      [id],
    );
    const related = await q<CardRow>(
      `${CARD_SELECT} where a.status = 'published' and c.slug = $1 and a.id <> $2 order by a.created_at desc limit 4`,
      [row.category, id],
    );
    const ratingRows = await q<{ avg: string | null; n: number }>(
      "select round(avg(rating)::numeric, 1)::text as avg, count(*)::int as n from reviews where artwork_id = $1",
      [id],
    );
    const reviewRows = await q<{ id: string; rating: number; body: string | null; author: string; created_at: string }>(
      `select r.id, r.rating, r.body, coalesce(p.display_name, 'Collector') as author,
        to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD') as created_at
       from reviews r
       left join profiles p on p.user_id = r.buyer_id
       where r.artwork_id = $1
       order by r.created_at desc
       limit 12`,
      [id],
    );
    const card = mapCard(row);
    return ok({
      ...card,
      description: row.description,
      dimensions: row.dimensions,
      medium: row.medium,
      year: row.creation_year == null ? null : num(row.creation_year),
      availability: row.availability,
      images: images.length ? images.map((image) => image.url) : [row.image_url],
      phone: row.phone,
      bio: row.bio,
      username: row.username,
      sellerStatus: row.seller_status,
      featured: Boolean(row.featured),
      rating: ratingRows[0]?.avg == null ? null : Number(ratingRows[0].avg),
      ratingCount: num(ratingRows[0]?.n),
      reviews: reviewRows.map((review) => ({
        id: review.id,
        author: review.author,
        rating: num(review.rating),
        body: review.body ?? "",
        createdAt: review.created_at,
      })),
      related: related.map(mapCard),
    });
  });

export const getArtist = createServerFn({ method: "GET" })
  .validator((id: string) => clip(id, 80))
  .handler(async ({ data: id }) => {
    const rows = await q<{
      user_id: string;
      display_name: string;
      location: string;
      bio: string | null;
      username: string;
      is_sample: boolean;
      phone: string | null;
      share_phone: boolean;
    }>(
      `select user_id, display_name, location, bio, username, is_sample,
        case when share_phone then phone else null end as phone, share_phone
       from profiles
       where user_id = $1 and role = 'seller' and seller_status = 'approved'`,
      [id],
    );
    const artist = rows[0];
    if (!artist) return fail("That studio is not public.");
    const works = await q<CardRow>(
      `${CARD_SELECT} where a.seller_id = $1 and a.status in ('published','sold') order by a.created_at desc limit 24`,
      [id],
    );
    return ok({
      userId: artist.user_id,
      displayName: artist.display_name,
      location: artist.location,
      bio: artist.bio ?? "",
      username: artist.username,
      isSample: Boolean(artist.is_sample),
      phone: artist.phone,
      works: works.map(mapCard),
    });
  });

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Result<Profile | null>> => {
    return ok(await readProfile(context.userId));
  });

export const completeBuyer = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: BuyerFields) => input)
  .handler(async ({ context, data }): Promise<Result<Profile>> => {
    if (limited(`reg:${context.userId}`, 8)) return fail("Too many attempts. Wait a little and try again.");
    const existing = await readProfile(context.userId);
    if (existing) return fail("You already have a profile.");
    const config = await loadConfig();
    const problem = checkPerson(data, config.minAge);
    if (problem) return fail(problem);
    const username = clip(data.username, 20).toLowerCase();
    if (await usernameTaken(username, context.userId)) return fail("That username is taken.");
    const first = clip(data.firstName, 60);
    const last = clip(data.lastName, 60);
    await q(
      `insert into profiles (user_id, role, username, first_name, last_name, display_name, age, location, seller_status)
       values ($1,'buyer',$2,$3,$4,$5,$6,$7,'none')`,
      [context.userId, username, first, last, `${first} ${last}`, Number(data.age), clip(data.location, 80)],
    );
    await audit(context.userId, "buyer.register", context.userId, "Buyer profile created");
    const profile = await readProfile(context.userId);
    if (!profile) return fail("Profile could not be saved.");
    return ok(profile);
  });

export const completeSeller = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: SellerFields) => input)
  .handler(async ({ context, data }): Promise<Result<Profile>> => {
    if (limited(`reg:${context.userId}`, 8)) return fail("Too many attempts. Wait a little and try again.");
    const existing = await readProfile(context.userId);
    if (existing?.role === "seller") return fail("You already have a studio.");
    if (existing?.isSample) return fail("Sample studios cannot be edited this way.");
    const config = await loadConfig();
    const person = checkPerson(data, config.minAge);
    if (person) return fail(person);
    const seller = checkSeller(data);
    if (seller) return fail(seller);
    const username = clip(data.username, 20).toLowerCase();
    if (await usernameTaken(username, context.userId)) return fail("That username is taken.");
    const first = clip(data.firstName, 60);
    const last = clip(data.lastName, 60);
    const display = clip(data.displayName, 80) || `${first} ${last}`;
    const status = config.approvalRequired ? "pending" : "approved";
    if (existing) {
      await q(
        `update profiles set role = 'seller', username = $2, first_name = $3, last_name = $4,
          display_name = $5, age = $6, sex = $7, location = $8, address = $9, phone = $10,
          seller_status = $11, bank_name = $12, bank_account_name = $13, bank_account_number = $14,
          updated_at = now()
         where user_id = $1 and is_sample = false`,
        [
          context.userId,
          username,
          first,
          last,
          display,
          Number(data.age),
          data.sex,
          clip(data.location, 80),
          clip(data.address, 200),
          clip(data.phone, 20),
          status,
          clip(data.bankName, 60),
          clip(data.bankAccountName, 80),
          clip(data.bankAccountNumber, 10),
        ],
      );
    } else {
      await q(
        `insert into profiles (
          user_id, role, username, first_name, last_name, display_name, age, sex, location, address, phone,
          seller_status, bank_name, bank_account_name, bank_account_number
        ) values ($1,'seller',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          context.userId,
          username,
          first,
          last,
          display,
          Number(data.age),
          data.sex,
          clip(data.location, 80),
          clip(data.address, 200),
          clip(data.phone, 20),
          status,
          clip(data.bankName, 60),
          clip(data.bankAccountName, 80),
          clip(data.bankAccountNumber, 10),
        ],
      );
    }
    await q(
      `insert into seller_agreements (id, user_id, version, fee_kobo, accepted_terms, explicit_consent)
       values ($1,$2,$3,$4,$5,true)`,
      [nid("agr"), context.userId, config.feeVersion, config.feeKobo, agreementText(config.feeKobo)],
    );
    await audit(context.userId, "seller.register", context.userId, `Seller agreement ${config.feeVersion}`);
    const profile = await readProfile(context.userId);
    if (!profile) return fail("Studio could not be saved.");
    return ok(profile);
  });

export const acceptCurrentFee = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { accepted: boolean }) => input)
  .handler(async ({ context, data }) => {
    if (data.accepted !== true) return fail("The agreement has to be accepted explicitly.");
    const profile = await readProfile(context.userId);
    if (!profile || profile.role !== "seller") return fail("Only sellers accept the studio agreement.");
    const config = await loadConfig();
    await q(
      `insert into seller_agreements (id, user_id, version, fee_kobo, accepted_terms, explicit_consent)
       values ($1,$2,$3,$4,$5,true)`,
      [nid("agr"), context.userId, config.feeVersion, config.feeKobo, agreementText(config.feeKobo)],
    );
    await audit(context.userId, "seller.agreement", context.userId, config.feeVersion);
    return ok(await readProfile(context.userId));
  });

export const updateBuyer = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { firstName: string; lastName: string; username: string; location: string }) => input)
  .handler(async ({ context, data }) => {
    const profile = await readProfile(context.userId);
    if (!profile) return fail("Finish your profile first.");
    const first = clip(data.firstName, 60);
    const last = clip(data.lastName, 60);
    const username = clip(data.username, 20).toLowerCase();
    const location = clip(data.location, 80);
    if (!nameOk(first) || !nameOk(last)) return fail("Check the name fields.");
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return fail("Usernames are 3–20 letters, numbers, or underscores.");
    if (location.length < 2) return fail("Add a location.");
    if (await usernameTaken(username, context.userId)) return fail("That username is taken.");
    const display = profile.role === "seller" ? profile.displayName : `${first} ${last}`;
    await q(
      `update profiles set first_name = $2, last_name = $3, username = $4, location = $5,
        display_name = case when role = 'seller' then display_name else $6 end, updated_at = now()
       where user_id = $1 and is_sample = false`,
      [context.userId, first, last, username, location, display],
    );
    await audit(context.userId, "profile.update", context.userId, "Name, username, or location changed");
    return ok(await readProfile(context.userId));
  });

export const updateSellerProfile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    (input: {
      firstName: string;
      lastName: string;
      username: string;
      location: string;
      address: string;
      phone: string;
      bio: string;
      displayName: string;
      sharePhone: boolean;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    const profile = await readProfile(context.userId);
    if (!profile || profile.role !== "seller") return fail("Open a studio first.");
    const first = clip(data.firstName, 60);
    const last = clip(data.lastName, 60);
    const username = clip(data.username, 20).toLowerCase();
    if (!nameOk(first) || !nameOk(last)) return fail("Check the name fields.");
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return fail("Check the username.");
    if (await usernameTaken(username, context.userId)) return fail("That username is taken.");
    const digits = clip(data.phone, 20).replace(/[^\d]/g, "");
    if (digits.length < 10) return fail("Enter a usable phone number.");
    if (clip(data.address, 200).length < 8) return fail("Add an address.");
    await q(
      `update profiles set first_name=$2, last_name=$3, username=$4, location=$5, address=$6, phone=$7,
        bio=$8, display_name=$9, share_phone=$10, updated_at=now()
       where user_id=$1 and role='seller' and is_sample=false`,
      [
        context.userId,
        first,
        last,
        username,
        clip(data.location, 80),
        clip(data.address, 200),
        clip(data.phone, 20),
        clip(data.bio, 600),
        clip(data.displayName, 80) || `${first} ${last}`,
        data.sharePhone === true,
      ],
    );
    await audit(context.userId, "seller.profile", context.userId, "Public studio profile updated");
    return ok(await readProfile(context.userId));
  });

export const updateBank = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { bankName: string; bankAccountName: string; bankAccountNumber: string }) => input)
  .handler(async ({ context, data }) => {
    const profile = await readProfile(context.userId);
    if (!profile || profile.role !== "seller") return fail("Only sellers store a bank account.");
    const number = clip(data.bankAccountNumber, 10);
    if (!/^\d{10}$/.test(number)) return fail("Account numbers are 10 digits. Format only — not a live bank check.");
    if (clip(data.bankName, 60).length < 2 || clip(data.bankAccountName, 80).length < 2) {
      return fail("Add the bank and the account name.");
    }
    await q(
      `update profiles set bank_name=$2, bank_account_name=$3, bank_account_number=$4, updated_at=now()
       where user_id=$1 and role='seller' and is_sample=false`,
      [context.userId, clip(data.bankName, 60), clip(data.bankAccountName, 80), number],
    );
    await audit(context.userId, "seller.bank", context.userId, "Bank details replaced. Number not stored in the audit log.");
    return ok(true);
  });

export const getMyBank = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<{ bank_name: string | null; bank_account_name: string | null; bank_account_number: string | null }>(
      `select bank_name, bank_account_name, bank_account_number from profiles
       where user_id = $1 and role = 'seller' and is_sample = false`,
      [context.userId],
    );
    const row = rows[0];
    if (!row) return ok(null);
    return ok({
      bankName: row.bank_name ?? "",
      bankAccountName: row.bank_account_name ?? "",
      bankAccountNumber: row.bank_account_number ?? "",
    });
  });

export const myFavoriteIds = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<{ artwork_id: string }>(
      "select artwork_id from favorites where user_id = $1",
      [context.userId],
    );
    return rows.map((row) => row.artwork_id);
  });

export const listFavorites = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<CardRow>(
      `${CARD_SELECT}
       join favorites fav on fav.artwork_id = a.id
       where fav.user_id = $1
       order by fav.created_at desc`,
      [context.userId],
    );
    return rows.map(mapCard);
  });

export const toggleFavorite = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((artworkId: string) => clip(artworkId, 80))
  .handler(async ({ context, data: artworkId }) => {
    const existing = await q(
      "select artwork_id from favorites where user_id = $1 and artwork_id = $2",
      [context.userId, artworkId],
    );
    if (existing.length) {
      await q("delete from favorites where user_id = $1 and artwork_id = $2", [context.userId, artworkId]);
      return ok({ saved: false });
    }
    const art = await q("select id from artworks where id = $1 and status in ('published','sold')", [artworkId]);
    if (!art.length) return fail("That work cannot be saved.");
    await q("insert into favorites (user_id, artwork_id) values ($1,$2)", [context.userId, artworkId]);
    return ok({ saved: true });
  });

export const listCart = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await q(RELEASE_EXPIRED_SQL);
    const rows = await q<CardRow>(
      `${CARD_SELECT}
       join cart_items cart on cart.artwork_id = a.id
       where cart.user_id = $1
       order by cart.created_at desc`,
      [context.userId],
    );
    return rows.map(mapCard);
  });

export const addToCart = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((artworkId: string) => clip(artworkId, 80))
  .handler(async ({ context, data: artworkId }) => {
    const rows = await q<{ seller_id: string; status: string }>(
      "select seller_id, status from artworks where id = $1",
      [artworkId],
    );
    const art = rows[0];
    if (!art || art.status !== "published") return fail("Only published work can sit in the cart.");
    if (art.seller_id === context.userId) return fail("You cannot buy your own artwork.");
    await q(
      "insert into cart_items (user_id, artwork_id) values ($1,$2) on conflict do nothing",
      [context.userId, artworkId],
    );
    return ok(true);
  });

export const removeFromCart = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((artworkId: string) => clip(artworkId, 80))
  .handler(async ({ context, data }) => {
    await q("delete from cart_items where user_id = $1 and artwork_id = $2", [context.userId, data]);
    return ok(true);
  });

async function reserveFor(
  buyerId: string,
  artworkId: string,
  idempotencyKey: string,
): Promise<Result<{ orderId: string }>> {
  await q(RELEASE_EXPIRED_SQL);
  const config = await loadConfig();
  const rows = await q<{
    seller_id: string;
    status: string;
    price_kobo: number;
    seller_status: string;
  }>(
    `select a.seller_id, a.status, a.price_kobo, p.seller_status
     from artworks a join profiles p on p.user_id = a.seller_id where a.id = $1`,
    [artworkId],
  );
  const art = rows[0];
  if (!art) return fail("That work is not available.");
  const block = purchaseBlock({
    priceKobo: num(art.price_kobo),
    feeKobo: 0,
    sellerStatus: art.seller_status,
    buyerIsSeller: art.seller_id === buyerId,
    status: art.status,
  });
  if (block && art.status === "reserved") {
    const mine = await q<{ id: string }>(
      `select o.id from orders o
       join order_items i on i.order_id = o.id
       where o.buyer_id = $1 and i.artwork_id = $2 and o.status = 'pending_payment'
       limit 1`,
      [buyerId, artworkId],
    );
    if (mine[0]) return ok({ orderId: mine[0].id });
  }
  if (block) return fail(block);
  const pending = await q<{ id: string }>(
    `select o.id from orders o
     join order_items i on i.order_id = o.id
     where o.buyer_id = $1 and i.artwork_id = $2 and o.status = 'pending_payment'
     limit 1`,
    [buyerId, artworkId],
  );
  if (pending[0]) return ok({ orderId: pending[0].id });
  const key = clip(idempotencyKey, 80) || nid("idem");
  const existingKey = await q<{ id: string; buyer_id: string }>(
    "select id, buyer_id from orders where idempotency_key = $1",
    [key],
  );
  if (existingKey[0]) {
    if (existingKey[0].buyer_id !== buyerId) return fail("That checkout reference is already used.");
    return ok({ orderId: existingKey[0].id });
  }
  try {
    const created = await q<{ order_id: string }>(RESERVE_SQL, [
      artworkId,
      buyerId,
      0,
      config.feeVersion,
      nid("ord"),
      key,
    ]);
    if (!created[0]) return fail("This artwork was just taken.");
    await q("delete from cart_items where user_id = $1 and artwork_id = $2", [buyerId, artworkId]);
    return ok({ orderId: created[0].order_id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/unique|idempotency/i.test(message)) {
      const again = await q<{ id: string; buyer_id: string }>(
        "select id, buyer_id from orders where idempotency_key = $1",
        [key],
      );
      if (again[0]?.buyer_id === buyerId) return ok({ orderId: again[0].id });
    }
    console.error("reserve failed", message);
    return fail("Checkout could not start. Try again.");
  }
}

export const createOrder = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { artworkId: string; idempotencyKey: string }) => input)
  .handler(async ({ context, data }) => reserveFor(context.userId, clip(data.artworkId, 80), data.idempotencyKey));

export const checkoutCart = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { idempotencyKey: string }) => input)
  .handler(async ({ context, data }) => {
    const items = await q<{ artwork_id: string }>(
      "select artwork_id from cart_items where user_id = $1 order by created_at",
      [context.userId],
    );
    if (!items.length) return fail("Your cart is empty.");
    const orders: string[] = [];
    const errors: string[] = [];
    for (const item of items) {
      const result = await reserveFor(context.userId, item.artwork_id, `${data.idempotencyKey}:${item.artwork_id}`);
      if (result.ok) orders.push(result.data.orderId);
      else errors.push(result.error);
    }
    if (!orders.length) return fail(errors[0] ?? "Nothing in the cart could be checked out.");
    return ok({ orders, errors });
  });

async function loadReceipt(orderId: string, userId: string, admin: boolean): Promise<OrderReceipt | null> {
  const rows = await q<{
    id: string;
    status: string;
    gross_kobo: number;
    processing_fee_kobo: number;
    price_kobo: number;
    title: string;
    artwork_id: string;
    image_url: string | null;
    seller_name: string;
    buyer_name: string;
    buyer_id: string;
    seller_id: string;
    created_at: string;
    paid_at: string | null;
    category: string | null;
  }>(
    `select o.id, o.status, o.gross_kobo, o.processing_fee_kobo, oi.price_kobo,
      oi.title, oi.artwork_id, a.image_url, c.slug as category, sp.display_name as seller_name,
      coalesce(bp.display_name, 'Collector') as buyer_name, o.buyer_id, oi.seller_id,
      to_char(o.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at,
      to_char(o.paid_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as paid_at
     from orders o
     join order_items oi on oi.order_id = o.id
     left join artworks a on a.id = oi.artwork_id
     left join categories c on c.id = a.category_id
     left join profiles sp on sp.user_id = oi.seller_id
     left join profiles bp on bp.user_id = o.buyer_id
     where o.id = $1`,
    [orderId],
  );
  const row = rows[0];
  if (!row) return null;
  if (!admin && row.buyer_id !== userId && row.seller_id !== userId) return null;
  const category = row.category === "handmade" ? "handmade" : row.category === "digital" ? "digital" : "";
  const buyerPaid = row.buyer_id === userId && row.status === "paid";
  return {
    id: row.id,
    status: row.status,
    grossKobo: num(row.gross_kobo),
    feeKobo: 0,
    processingKobo: num(row.processing_fee_kobo),
    netKobo: num(row.price_kobo),
    title: row.title,
    artworkId: row.artwork_id,
    imageUrl: row.image_url,
    sellerName: row.seller_name ?? "Artist",
    buyerName: row.buyer_name,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    category,
    fileUrl: buyerPaid && category === "digital" && row.image_url ? row.image_url : null,
  };
}

export const getOrder = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((id: string) => clip(id, 80))
  .handler(async ({ context, data }) => {
    const profile = await readProfile(context.userId);
    const receipt = await loadReceipt(data, context.userId, Boolean(profile?.isAdmin));
    if (!receipt) return fail("That order is not yours.");
    return ok(receipt);
  });

export const confirmPayment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { orderId: string; reference: string }) => ({
    orderId: clip(input?.orderId, 80),
    reference: clip(input?.reference, 120),
  }))
  .handler(async ({ context, data: { orderId, reference } }) => {
    const current = await q<{ status: string; buyer_id: string; gross_kobo: number }>(
      "select status, buyer_id, gross_kobo from orders where id = $1",
      [orderId],
    );
    const order = current[0];
    if (!order || order.buyer_id !== context.userId) return fail("That order is not yours.");
    if (order.status === "paid") {
      const receipt = await loadReceipt(orderId, context.userId, false);
      return receipt ? ok(receipt) : fail("Receipt missing.");
    }
    if (order.status !== "pending_payment") return fail("This checkout is no longer open.");
    if (!reference) return fail("Missing Paystack payment reference.");

    const { verifyPaystackTransaction } = await import("./paystack.server");
    let verification;
    try {
      verification = await verifyPaystackTransaction(reference);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Could not verify payment with Paystack.");
    }
    if (!verification.verified) {
      return fail(verification.gateway_response || "Paystack payment has not been completed.");
    }
    if (verification.currency.toUpperCase() !== "NGN") {
      return fail("Unexpected payment currency from Paystack.");
    }
    if (verification.amount_kobo !== num(order.gross_kobo)) {
      return fail("Verified payment amount does not match this order.");
    }
    const metaOrderId =
      typeof verification.metadata?.orderId === "string" ? verification.metadata.orderId : null;
    if (metaOrderId && metaOrderId !== orderId) {
      return fail("This payment reference belongs to a different order.");
    }
    if (!metaOrderId && !verification.reference.includes(orderId)) {
      return fail("This payment reference does not match this order.");
    }

    const paid = await q(CONFIRM_SQL, [orderId, context.userId, verification.reference]);
    if (!paid.length) return fail("Payment could not be verified. The work may have been released.");
    const receipt = await loadReceipt(orderId, context.userId, false);
    if (!receipt) return fail("Paid, but the receipt could not be read.");
    return ok(receipt);
  });

export const cancelPayment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((orderId: string) => clip(orderId, 80))
  .handler(async ({ context, data }) => {
    await q(CANCEL_SQL, [data, context.userId]);
    return ok(true);
  });

export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<{
      id: string;
      status: string;
      gross_kobo: number;
      title: string;
      image_url: string | null;
      created_at: string;
    }>(
      `select o.id, o.status, o.gross_kobo, oi.title, a.image_url,
        to_char(o.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as created_at
       from orders o
       join order_items oi on oi.order_id = o.id
       left join artworks a on a.id = oi.artwork_id
       where o.buyer_id = $1
       order by o.created_at desc
       limit 40`,
      [context.userId],
    );
    return rows.map((row) => ({
      id: row.id,
      status: row.status,
      grossKobo: num(row.gross_kobo),
      title: row.title,
      imageUrl: row.image_url,
      createdAt: row.created_at,
    }));
  });

export const addReview = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { orderId: string; rating: number; body: string }) => input)
  .handler(async ({ context, data }) => {
    const rating = Number(data.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Choose a rating from 1 to 5.");
    const rows = await q<{ artwork_id: string }>(
      `select oi.artwork_id from orders o
       join order_items oi on oi.order_id = o.id
       where o.id = $1 and o.buyer_id = $2 and o.status = 'paid'`,
      [clip(data.orderId, 80), context.userId],
    );
    if (!rows[0]) return fail("You can review a work after its payment is verified.");
    const inserted = await q<{ id: string }>(
      `insert into reviews (id, order_id, artwork_id, buyer_id, rating, body)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (order_id) do nothing
       returning id`,
      [nid("rev"), clip(data.orderId, 80), rows[0].artwork_id, context.userId, rating, clip(data.body, 500)],
    );
    if (!inserted.length) return fail("You already reviewed this order.");
    return ok(true);
  });

export const sendInquiry = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { artworkId: string; message: string }) => input)
  .handler(async ({ context, data }) => {
    if (limited(`inq:${context.userId}`, 10)) return fail("That is enough notes for now.");
    const message = clip(data.message, 1000);
    if (message.length < 8) return fail("Write a short note so the artist knows what you need.");
    const rows = await q<{ seller_id: string; title: string }>(
      "select seller_id, title from artworks where id = $1 and status in ('published','sold','reserved')",
      [clip(data.artworkId, 80)],
    );
    if (!rows[0]) return fail("That work is not open for notes.");
    if (rows[0].seller_id === context.userId) return fail("This is your own work.");
    await q(
      "insert into inquiries (id, artwork_id, seller_id, buyer_id, message) values ($1,$2,$3,$4,$5)",
      [nid("inq"), clip(data.artworkId, 80), rows[0].seller_id, context.userId, message],
    );
    await q(
      "insert into notifications (id, user_id, title, body) values ($1,$2,$3,$4)",
      [nid("note"), rows[0].seller_id, "New note", `A collector wrote about ${rows[0].title}.`],
    );
    return ok(true);
  });

export const reportArtwork = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { artworkId: string; reason: string }) => input)
  .handler(async ({ context, data }) => {
    if (limited(`rep:${context.userId}`, 6)) return fail("Report limit reached for now.");
    const reason = clip(data.reason, 500);
    if (reason.length < 8) return fail("Tell us briefly what is wrong.");
    await q(
      "insert into reports (id, artwork_id, reporter_id, reason) values ($1,$2,$3,$4)",
      [nid("rep"), clip(data.artworkId, 80), context.userId, reason],
    );
    return ok(true);
  });

export const listNotifications = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<{ id: string; title: string; body: string; created_at: string }>(
      `select id, title, body, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"') as created_at
       from notifications where user_id = $1 order by created_at desc limit 20`,
      [context.userId],
    );
    return rows;
  });

export type ArtworkInput = {
  id?: string | null;
  title: string;
  description: string;
  category: "digital" | "handmade";
  priceNaira: number;
  location: string;
  imageData: string;
  extraImages: string[];
  dimensions: string;
  medium: string;
  year: number | null;
  availability: string;
  publish: boolean;
  rightsConfirmed: boolean;
};

export const saveArtwork = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: ArtworkInput) => input)
  .handler(async ({ context, data }) => {
    const profile = await readProfile(context.userId);
    if (!profile || profile.role !== "seller") return fail("Open a studio before uploading.");
    if (profile.sellerStatus !== "approved") return fail("Your studio is not approved to publish yet.");
    const title = clip(data.title, 80);
    const description = clip(data.description, 2000);
    const location = clip(data.location, 80);
    if (title.length < 2 || description.length < 12 || location.length < 2) {
      return fail("Add a title, a real description, and where the work lives.");
    }
    if (data.category !== "digital" && data.category !== "handmade") return fail("Choose digital or handmade.");
    let priceKobo = 0;
    try {
      priceKobo = nairaToKobo(Number(data.priceNaira));
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Check the price.");
    }
    const config = await loadConfig();
    if (data.publish && data.rightsConfirmed !== true) {
      return fail("Confirm you have the right to sell this work.");
    }
    const extras = (data.extraImages ?? []).slice(0, 3);
    const images = [data.imageData, ...extras].filter((item) => item && item.length > 0);
    if (!data.id && !imageOk(data.imageData)) return fail("Add a JPG, PNG, or WebP image under the size limit.");
    for (const image of images) {
      if (!imageOk(image)) return fail("One of the images is not a supported file, or it is too large.");
    }
    const year = data.year == null || data.year === 0 ? null : Number(data.year);
    if (year != null && (!Number.isInteger(year) || year < 1900 || year > 2100)) return fail("Check the year.");
    const categoryId = data.category === "digital" ? "cat_digital" : "cat_handmade";
    let status = "draft";
    if (data.publish) status = config.reviewRequired ? "pending_review" : "published";
    if (data.id) {
      const current = await q<{ status: string; image_url: string }>(
        "select status, image_url from artworks where id = $1 and seller_id = $2",
        [clip(data.id, 80), context.userId],
      );
      if (!current[0]) return fail("That work is not yours.");
      if (current[0].status === "sold" || current[0].status === "reserved") {
        return fail("Sold or reserved work cannot be edited.");
      }
      const image = imageOk(data.imageData) ? data.imageData : current[0].image_url;
      await q(
        `update artworks set category_id=$3, title=$4, description=$5, price_kobo=$6, location=$7, image_url=$8,
          dimensions=$9, medium=$10, creation_year=$11, availability=$12, status=$13, rights_confirmed=$14, updated_at=now()
         where id=$1 and seller_id=$2 and status in ('draft','pending_review','published','rejected')`,
        [
          clip(data.id, 80),
          context.userId,
          categoryId,
          title,
          description,
          priceKobo,
          location,
          image,
          clip(data.dimensions, 40) || null,
          clip(data.medium, 80) || null,
          year,
          clip(data.availability, 80) || null,
          status,
          data.rightsConfirmed === true,
        ],
      );
      if (images.length && imageOk(data.imageData)) {
        await q("delete from artwork_images where artwork_id = $1", [clip(data.id, 80)]);
        for (let i = 0; i < images.length; i += 1) {
          await q(
            "insert into artwork_images (id, artwork_id, url, sort_order) values ($1,$2,$3,$4)",
            [nid("img"), clip(data.id, 80), images[i], i],
          );
        }
      }
      return ok({ id: clip(data.id, 80), status });
    }
    const id = nid("art");
    await q(
      `insert into artworks (
        id, seller_id, category_id, title, description, price_kobo, location, image_url,
        dimensions, medium, creation_year, availability, status, rights_confirmed
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        id,
        context.userId,
        categoryId,
        title,
        description,
        priceKobo,
        location,
        data.imageData,
        clip(data.dimensions, 40) || null,
        clip(data.medium, 80) || null,
        year,
        clip(data.availability, 80) || null,
        status,
        data.rightsConfirmed === true,
      ],
    );
    for (let i = 0; i < images.length; i += 1) {
      await q("insert into artwork_images (id, artwork_id, url, sort_order) values ($1,$2,$3,$4)", [
        nid("img"),
        id,
        images[i],
        i,
      ]);
    }
    return ok({ id, status });
  });

export const setMyArtworkStatus = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string; status: "draft" | "rejected" }) => input)
  .handler(async ({ context, data }) => {
    if (data.status !== "draft" && data.status !== "rejected") return fail("That status is not available to you.");
    const updated = await q(
      `update artworks set status = $3, updated_at = now()
       where id = $1 and seller_id = $2 and status in ('published','draft','pending_review','rejected')
       returning id`,
      [clip(data.id, 80), context.userId, data.status],
    );
    if (!updated.length) return fail("That work cannot be changed. Sold and reserved works stay locked.");
    return ok(true);
  });

export const listMyArtworks = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<{
      id: string;
      title: string;
      price_kobo: number;
      status: string;
      image_url: string;
      location: string;
      category: string;
      description: string;
      dimensions: string | null;
      medium: string | null;
      creation_year: number | null;
      availability: string | null;
    }>(
      `select a.id, a.title, a.price_kobo, a.status, a.image_url, a.location, c.slug as category,
        a.description, a.dimensions, a.medium, a.creation_year, a.availability
       from artworks a join categories c on c.id = a.category_id
       where a.seller_id = $1
       order by a.updated_at desc`,
      [context.userId],
    );
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      priceKobo: num(row.price_kobo),
      status: row.status,
      imageUrl: row.image_url,
      location: row.location,
      category: row.category,
      description: row.description,
      dimensions: row.dimensions ?? "",
      medium: row.medium ?? "",
      year: row.creation_year == null ? null : num(row.creation_year),
      availability: row.availability ?? "",
    }));
  });

export const sellerDashboard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const profile = await readProfile(context.userId);
    if (!profile || profile.role !== "seller") return fail("Sellers only.");
    const counts = await q<{
      total: number;
      published: number;
      drafts: number;
      pending: number;
      sold: number;
      reserved: number;
    }>(
      `select
        count(*)::int as total,
        count(*) filter (where status = 'published')::int as published,
        count(*) filter (where status = 'draft')::int as drafts,
        count(*) filter (where status = 'pending_review')::int as pending,
        count(*) filter (where status = 'sold')::int as sold,
        count(*) filter (where status = 'reserved')::int as reserved
       from artworks where seller_id = $1`,
      [context.userId],
    );
    const gross = await q<{ v: number }>(
      `select coalesce(sum(oi.price_kobo),0)::bigint as v
       from order_items oi join orders o on o.id = oi.order_id
       where oi.seller_id = $1 and o.status = 'paid'`,
      [context.userId],
    );
    const pendingPay = await q<{ v: number }>(
      `select coalesce(sum(amount_kobo),0)::bigint as v from payouts where seller_id = $1 and status = 'pending'`,
      [context.userId],
    );
    const donePay = await q<{ v: number }>(
      `select coalesce(sum(amount_kobo),0)::bigint as v from payouts where seller_id = $1 and status = 'completed'`,
      [context.userId],
    );
    const sales = await q<{
      id: string;
      title: string;
      status: string;
      price_kobo: number;
      created_at: string;
    }>(
      `select o.id, oi.title, o.status, oi.price_kobo,
        to_char(o.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"') as created_at
       from order_items oi join orders o on o.id = oi.order_id
       where oi.seller_id = $1
       order by o.created_at desc limit 8`,
      [context.userId],
    );
    const c = counts[0];
    const earned = num(gross[0]?.v);
    const available = earned - num(pendingPay[0]?.v) - num(donePay[0]?.v);
    return ok({
      profile,
      total: num(c?.total),
      published: num(c?.published),
      drafts: num(c?.drafts),
      pending: num(c?.pending),
      sold: num(c?.sold),
      reserved: num(c?.reserved),
      grossKobo: earned,
      feesKobo: 0,
      netKobo: earned,
      pendingPayoutKobo: num(pendingPay[0]?.v),
      completedPayoutKobo: num(donePay[0]?.v),
      availableKobo: available,
      sales: sales.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        grossKobo: num(row.price_kobo),
        netKobo: num(row.price_kobo),
        createdAt: row.created_at,
      })),
    });
  });

export const listInquiries = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<{
      id: string;
      message: string;
      created_at: string;
      title: string;
      buyer: string;
      reply: string | null;
    }>(
      `select i.id, i.message, i.reply, a.title, coalesce(p.display_name, 'Collector') as buyer,
        to_char(i.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"') as created_at
       from inquiries i
       join artworks a on a.id = i.artwork_id
       left join profiles p on p.user_id = i.buyer_id
       where i.seller_id = $1
       order by i.created_at desc limit 30`,
      [context.userId],
    );
    return rows;
  });

export const replyToInquiry = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string; reply: string }) => input)
  .handler(async ({ context, data }) => {
    const profile = await readProfile(context.userId);
    if (!profile || profile.role !== "seller") return fail("Only the studio can reply.");
    const reply = clip(data.reply, 1000);
    if (reply.length < 2) return fail("Write a short reply.");
    const rows = await q<{ buyer_id: string; title: string }>(
      `update inquiries i
       set reply = $3, replied_at = now()
       from artworks a
       where i.id = $1 and i.seller_id = $2 and i.reply is null and a.id = i.artwork_id
       returning i.buyer_id, a.title`,
      [clip(data.id, 80), context.userId, reply],
    );
    const row = rows[0];
    if (!row) return fail("That note was already answered, or it is not yours.");
    await q(
      "insert into notifications (id, user_id, title, body) values ($1,$2,$3,$4)",
      [nid("note"), row.buyer_id, "Studio reply", `${profile.displayName} replied about ${row.title}.`],
    );
    return ok(true);
  });

export const requestPayout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { amountNaira: number }) => input)
  .handler(async ({ context, data }) => {
    const profile = await readProfile(context.userId);
    if (!profile || profile.role !== "seller") return fail("Sellers only.");
    if (!profile.bankLast4) return fail("Add a bank account before requesting a payout.");
    const net = await q<{ v: number }>(
      `select coalesce(sum(oi.price_kobo),0)::bigint as v
       from order_items oi join orders o on o.id = oi.order_id
       where oi.seller_id = $1 and o.status = 'paid'`,
      [context.userId],
    );
    const held = await q<{ v: number }>(
      `select coalesce(sum(amount_kobo),0)::bigint as v from payouts
       where seller_id = $1 and status in ('pending','completed')`,
      [context.userId],
    );
    const available = num(net[0]?.v) - num(held[0]?.v);
    let amount = 0;
    try {
      amount = nairaToKobo(Number(data.amountNaira));
    } catch {
      return fail("Enter a payout amount.");
    }
    if (amount > available) return fail("That is more than your available balance.");
    if (amount <= 0) return fail("Enter an amount above zero.");
    await q(
      "insert into payouts (id, seller_id, amount_kobo, status, note) values ($1,$2,$3,'pending',$4)",
      [nid("payo"), context.userId, amount, "Requested by the artist. A curator marks the transfer complete."],
    );
    await audit(context.userId, "payout.request", context.userId, `${amount} kobo`);
    return ok(true);
  });

export const listMyPayouts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<{ id: string; amount_kobo: number; status: string; created_at: string; note: string | null }>(
      `select id, amount_kobo, status, note,
        to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"') as created_at
       from payouts where seller_id = $1 order by created_at desc limit 20`,
      [context.userId],
    );
    return rows.map((row) => ({
      id: row.id,
      amountKobo: num(row.amount_kobo),
      status: row.status,
      note: row.note,
      createdAt: row.created_at,
    }));
  });

export const getAgreement = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const rows = await q<{ version: string; fee_kobo: number; accepted_at: string; accepted_terms: string }>(
      `select version, fee_kobo, accepted_terms,
        to_char(accepted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"') as accepted_at
       from seller_agreements where user_id = $1 order by accepted_at desc limit 5`,
      [context.userId],
    );
    return {
      currentFeeKobo: 0,
      text: agreementText(0),
      history: rows.map((row) => ({
        version: row.version,
        feeKobo: 0,
        acceptedAt: row.accepted_at,
        terms: num(row.fee_kobo) > 0 ? agreementText(0) : row.accepted_terms,
      })),
    };
  });

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await requireAdmin(context.userId);
    const config = await loadConfig();
    const stats = await q<{ sales: number; published: number; sellers: number; volume: number; open_reports: number }>(
      `select
        (select count(*)::int from orders where status = 'paid') as sales,
        (select count(*)::int from artworks where status = 'published') as published,
        (select count(*)::int from profiles where role = 'seller' and seller_status = 'approved') as sellers,
        (select coalesce(sum(gross_kobo),0)::bigint from orders where status = 'paid') as volume,
        (select count(*)::int from reports where status = 'open') as open_reports`,
    );
    const users = await q<{
      user_id: string;
      display_name: string;
      username: string;
      role: string;
      seller_status: string;
      is_admin: boolean;
      is_sample: boolean;
      email: string | null;
      bank_last4: string | null;
    }>(
      `select p.user_id, p.display_name, p.username, p.role, p.seller_status, p.is_admin, p.is_sample, u.email,
        case when p.bank_account_number is null then null else right(p.bank_account_number, 4) end as bank_last4
       from profiles p
       left join "user" u on u.id = p.user_id
       order by p.created_at desc limit 80`,
    );
    const works = await q<{
      id: string;
      title: string;
      status: string;
      seller: string;
      price_kobo: number;
      image_url: string;
      is_sample: boolean;
    }>(
      `select a.id, a.title, a.status, p.display_name as seller, a.price_kobo,
        a.image_url, p.is_sample
       from artworks a join profiles p on p.user_id = a.seller_id
       order by a.updated_at desc limit 80`,
    );
    const orders = await q<{
      id: string;
      status: string;
      gross_kobo: number;
      price_kobo: number;
      title: string;
      buyer: string;
    }>(
      `select o.id, o.status, o.gross_kobo, oi.price_kobo, oi.title,
        coalesce(bp.display_name, o.buyer_id) as buyer
       from orders o
       join order_items oi on oi.order_id = o.id
       left join profiles bp on bp.user_id = o.buyer_id
       order by o.created_at desc limit 30`,
    );
    const payouts = await q<{
      id: string;
      seller: string;
      amount_kobo: number;
      status: string;
      bank_name: string | null;
      bank_account_name: string | null;
      bank_account_number: string | null;
    }>(
      `select po.id, p.display_name as seller, po.amount_kobo, po.status,
        p.bank_name, p.bank_account_name, p.bank_account_number
       from payouts po join profiles p on p.user_id = po.seller_id
       order by po.created_at desc limit 20`,
    );
    const reports = await q<{ id: string; artwork_id: string; reason: string; status: string }>(
      "select id, artwork_id, reason, status from reports order by created_at desc limit 20",
    );
    const logs = await q<{ action: string; detail: string | null; created_at: string; actor_id: string | null }>(
      `select action, detail, actor_id, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"') as created_at
       from audit_logs order by created_at desc limit 30`,
    );
    const s = stats[0];
    return ok({
      config,
      sales: num(s?.sales),
      published: num(s?.published),
      sellers: num(s?.sellers),
      volumeKobo: num(s?.volume),
      openReports: num(s?.open_reports),
      users,
      works: works.map((row) => ({ ...row, priceKobo: num(row.price_kobo) })),
      orders: orders.map((row) => ({
        id: row.id,
        status: row.status,
        gross_kobo: num(row.gross_kobo),
        fee_kobo: 0,
        net_kobo: num(row.price_kobo),
        title: row.title,
        buyer: row.buyer,
        grossKobo: num(row.gross_kobo),
        feeKobo: 0,
        netKobo: num(row.price_kobo),
      })),
      payouts: payouts.map((row) => ({
        id: row.id,
        seller: row.seller,
        amountKobo: num(row.amount_kobo),
        status: row.status,
        bankName: row.bank_name,
        bankAccountName: row.bank_account_name,
        bankAccountNumber: row.bank_account_number,
      })),
      reports,
      logs,
    });
  });

export const activateConfiguredAdmin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const profile = await readProfile(context.userId);
    if (!profile) return fail("Finish your profile before activating the curator desk.");
    if (!(await isConfiguredAdmin(context.userId))) {
      return fail("This account is not the verified owner account configured for administrator access.");
    }

    // Only the verified, server-configured owner can activate the desk. This
    // also removes any legacy admin flags granted by the old first-user claim.
    await q(
      "update profiles set is_admin = (user_id = $1), updated_at = now() where is_admin = true or user_id = $1",
      [context.userId],
    );
    await audit(context.userId, "admin.owner.activate", context.userId, "Configured owner activated curator access");
    return ok(true);
  });

export const setSellerStatus = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { userId: string; status: string }) => input)
  .handler(async ({ context, data }) => {
    await requireAdmin(context.userId);
    if (!["pending", "approved", "suspended", "rejected"].includes(data.status)) {
      return fail("Unknown studio status.");
    }
    await q(
      `update profiles set seller_status = $2, updated_at = now()
       where user_id = $1 and role = 'seller'`,
      [clip(data.userId, 80), data.status],
    );
    await audit(context.userId, "seller.status", data.userId, data.status);
    return ok(true);
  });

export const moderateArtwork = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string; action: "publish" | "reject" | "feature" | "unfeature" }) => input)
  .handler(async ({ context, data }) => {
    await requireAdmin(context.userId);
    const id = clip(data.id, 80);
    if (data.action === "feature" || data.action === "unfeature") {
      await q("update artworks set featured = $2, updated_at = now() where id = $1", [
        id,
        data.action === "feature",
      ]);
    } else if (data.action === "publish") {
      await q(
        `update artworks set status = 'published', updated_at = now()
         where id = $1 and status in ('pending_review','rejected','draft')`,
        [id],
      );
    } else if (data.action === "reject") {
      await q(
        `update artworks set status = 'rejected', featured = false, updated_at = now()
         where id = $1 and status in ('published','pending_review','draft')`,
        [id],
      );
    } else return fail("Unknown action.");
    await audit(context.userId, "artwork.moderate", id, data.action);
    return ok(true);
  });

export const deleteSampleArtwork = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string }) => input)
  .handler(async ({ context, data }) => {
    await requireAdmin(context.userId);
    const id = clip(data.id, 80);
    if (!id) return fail("Choose a sample artwork to remove.");

    // Only sample-studio artworks without order history or reviews may be hard-deleted.
    // Related image rows, favorites, and cart rows cascade; report and inquiry rows are removed here.
    const rows = await q<{ id: string }>(
      `with target as materialized (
         select a.id
         from artworks a
         join profiles p on p.user_id = a.seller_id
         where a.id = $1
           and p.is_sample = true
           and a.status <> 'sold'
           and not exists (select 1 from order_items oi where oi.artwork_id = a.id)
           and not exists (select 1 from reviews r where r.artwork_id = a.id)
       ),
       removed_reports as (
         delete from reports r using target t where r.artwork_id = t.id
       ),
       removed_inquiries as (
         delete from inquiries i using target t where i.artwork_id = t.id
       ),
       removed_artwork as (
         delete from artworks a using target t where a.id = t.id returning a.id
       ),
       logged as (
         insert into audit_logs (id, actor_id, action, target, detail)
         select $2, $3, 'artwork.sample.delete', id, 'Removed sample artwork and its associated gallery image rows'
         from removed_artwork
         returning id
       )
       select id from removed_artwork`,
      [id, nid("aud"), context.userId],
    );
    if (!rows.length) {
      return fail("This can only remove a sample-studio artwork with no order history or reviews. Genuine seller artworks are protected.");
    }
    return ok(true);
  });

export const refundOrder = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { orderId: string; reason: string; restore: boolean }) => input)
  .handler(async ({ context, data }) => {
    await requireAdmin(context.userId);
    const reason = clip(data.reason, 300);
    if (reason.length < 4) return fail("Add a short reason. It stays on the refund record.");
    const rows = await q(REFUND_SQL, [clip(data.orderId, 80), reason, context.userId, data.restore === true]);
    if (!rows.length) return fail("Only a paid order can be refunded, and only once.");
    await audit(context.userId, "order.refund", data.orderId, reason);
    return ok(true);
  });

export const settlePayout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string; status: "completed" | "rejected" }) => input)
  .handler(async ({ context, data }) => {
    await requireAdmin(context.userId);
    if (data.status !== "completed" && data.status !== "rejected") return fail("Unknown payout status.");
    const rows = await q(
      `update payouts set status = $2, completed_at = case when $2 = 'completed' then now() else null end
       where id = $1 and status = 'pending' returning id`,
      [clip(data.id, 80), data.status],
    );
    if (!rows.length) return fail("That payout is not pending.");
    await audit(context.userId, "payout.settle", data.id, data.status);
    return ok(true);
  });

export const updateSettings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    (input: {
      feeNaira: number;
      minAge: number;
      reviewRequired: boolean;
      approvalRequired: boolean;
      contactEmail: string;
      contactPhone: string;
      contactAddress: string;
    }) => input,
  )
  .handler(async ({ context, data }) => {
    await requireAdmin(context.userId);
    const minAge = Number(data.minAge);
    if (!Number.isInteger(minAge) || minAge < 18 || minAge > 21) return fail("Minimum age stays between 18 and 21.");
    const pairs: [string, string][] = [
      ["fee_kobo", "0"],
      ["fee_version", "2026.3"],
      ["min_age", String(minAge)],
      ["require_artwork_review", data.reviewRequired ? "true" : "false"],
      ["require_seller_approval", data.approvalRequired ? "true" : "false"],
      ["contact_email", clip(data.contactEmail, 120)],
      ["contact_phone", clip(data.contactPhone, 40)],
      ["contact_address", clip(data.contactAddress, 200)],
    ];
    for (const [key, value] of pairs) {
      await q(
        `insert into platform_settings (key, value) values ($1,$2)
         on conflict (key) do update set value = excluded.value`,
        [key, value],
      );
    }
    await audit(context.userId, "settings.update", "platform", "Platform settings updated");
    return ok(true);
  });

export const closeReport = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: string) => clip(id, 80))
  .handler(async ({ context, data }) => {
    await requireAdmin(context.userId);
    await q("update reports set status = 'closed' where id = $1", [data]);
    return ok(true);
  });
