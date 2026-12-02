-- Three Fingers marketplace schema. Money is integer kobo (100 kobo = ₦1).

create table if not exists platform_settings (
  key text primary key,
  value text not null
);

create table if not exists profiles (
  user_id text primary key,
  role text not null check (role in ('buyer', 'seller')),
  is_admin boolean not null default false,
  username text not null,
  first_name text not null,
  last_name text not null,
  display_name text not null,
  age integer,
  sex text,
  location text not null default '',
  address text,
  phone text,
  bio text,
  share_phone boolean not null default false,
  seller_status text not null default 'none'
    check (seller_status in ('none', 'pending', 'approved', 'suspended', 'rejected')),
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_idx on profiles (lower(username));

create table if not exists seller_agreements (
  id text primary key,
  user_id text not null references profiles (user_id),
  version text not null,
  fee_kobo bigint not null,
  accepted_terms text not null,
  explicit_consent boolean not null,
  accepted_at timestamptz not null default now(),
  check (explicit_consent = true)
);

create index if not exists seller_agreements_user_idx on seller_agreements (user_id, accepted_at desc);

create table if not exists categories (
  id text primary key,
  slug text not null unique,
  name text not null
);

create table if not exists artworks (
  id text primary key,
  seller_id text not null references profiles (user_id),
  category_id text not null references categories (id),
  title text not null,
  description text not null,
  price_kobo bigint not null check (price_kobo > 0),
  location text not null,
  image_url text not null,
  dimensions text,
  medium text,
  creation_year integer,
  availability text,
  status text not null default 'draft'
    check (status in ('draft', 'pending_review', 'published', 'reserved', 'sold', 'rejected')),
  featured boolean not null default false,
  rights_confirmed boolean not null default false,
  reserved_order_id text,
  reserved_until timestamptz,
  sold_order_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists artworks_status_created_idx on artworks (status, created_at desc, id desc);
create index if not exists artworks_seller_idx on artworks (seller_id);
create index if not exists artworks_category_idx on artworks (category_id, status);

create table if not exists artwork_images (
  id text primary key,
  artwork_id text not null references artworks (id) on delete cascade,
  url text not null,
  sort_order integer not null default 0
);

create index if not exists artwork_images_artwork_idx on artwork_images (artwork_id, sort_order);

create table if not exists favorites (
  user_id text not null,
  artwork_id text not null references artworks (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, artwork_id)
);

create table if not exists cart_items (
  user_id text not null,
  artwork_id text not null references artworks (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, artwork_id)
);

create table if not exists orders (
  id text primary key,
  buyer_id text not null,
  status text not null
    check (status in ('pending_payment', 'paid', 'failed', 'cancelled', 'refunded')),
  gross_kobo bigint not null,
  fee_kobo bigint not null,
  processing_fee_kobo bigint not null default 0,
  net_kobo bigint not null,
  fee_version text not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (fee_kobo >= 0 and processing_fee_kobo >= 0),
  check (gross_kobo > fee_kobo + processing_fee_kobo),
  check (net_kobo = gross_kobo - fee_kobo - processing_fee_kobo)
);

create index if not exists orders_buyer_idx on orders (buyer_id, created_at desc);

create table if not exists order_items (
  id text primary key,
  order_id text not null references orders (id),
  artwork_id text not null,
  seller_id text not null,
  title text not null,
  price_kobo bigint not null
);

create index if not exists order_items_order_idx on order_items (order_id);
create index if not exists order_items_artwork_idx on order_items (artwork_id);
create index if not exists order_items_seller_idx on order_items (seller_id);

create table if not exists payments (
  id text primary key,
  order_id text not null unique references orders (id),
  status text not null check (status in ('verified', 'failed')),
  amount_kobo bigint not null,
  provider text not null,
  provider_ref text not null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists commissions (
  id text primary key,
  order_id text not null unique references orders (id),
  seller_id text not null,
  fee_kobo bigint not null,
  fee_version text not null,
  created_at timestamptz not null default now()
);

create table if not exists ledger_entries (
  id text primary key,
  order_id text not null references orders (id),
  user_id text,
  entry_type text not null,
  amount_kobo bigint not null,
  created_at timestamptz not null default now()
);

create index if not exists ledger_user_idx on ledger_entries (user_id, created_at desc);
create index if not exists ledger_order_idx on ledger_entries (order_id);

create table if not exists payouts (
  id text primary key,
  seller_id text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  status text not null check (status in ('pending', 'completed', 'rejected')),
  note text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists payouts_seller_idx on payouts (seller_id, created_at desc);

create table if not exists refunds (
  id text primary key,
  order_id text not null unique references orders (id),
  amount_kobo bigint not null,
  fee_reversed_kobo bigint not null,
  reason text not null,
  actor_id text not null,
  restore_artwork boolean not null,
  created_at timestamptz not null default now()
);

create table if not exists notifications (
  id text primary key,
  user_id text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists notifications_user_idx on notifications (user_id, created_at desc);

create table if not exists reviews (
  id text primary key,
  order_id text not null unique references orders (id),
  artwork_id text not null,
  buyer_id text not null,
  rating integer not null check (rating between 1 and 5),
  body text,
  created_at timestamptz not null default now()
);

create table if not exists inquiries (
  id text primary key,
  artwork_id text not null,
  seller_id text not null,
  buyer_id text not null,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists inquiries_seller_idx on inquiries (seller_id, created_at desc);

create table if not exists reports (
  id text primary key,
  artwork_id text not null,
  reporter_id text,
  reason text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id text primary key,
  actor_id text,
  action text not null,
  target text,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_idx on audit_logs (created_at desc);
