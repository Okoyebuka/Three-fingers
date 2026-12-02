/** Sale statements. Each string is one Postgres statement so it commits or rolls back together. */

export const RELEASE_EXPIRED_SQL = `
with expired as (
  select id, reserved_order_id
  from artworks
  where status = 'reserved'
    and reserved_until is not null
    and reserved_until < now()
),
rel as (
  update artworks a
  set status = 'published',
      reserved_order_id = null,
      reserved_until = null,
      updated_at = now()
  from expired e
  where a.id = e.id
    and a.status = 'reserved'
  returning a.id
)
update orders o
set status = 'cancelled'
from expired e
where o.id = e.reserved_order_id
  and o.status = 'pending_payment'
returning o.id
`;

/** $1 artwork, $2 buyer, $3 fee kobo, $4 fee version, $5 order id, $6 idempotency key */
export const RESERVE_SQL = `
with lock as (
  update artworks
  set status = 'reserved',
      reserved_order_id = $5,
      reserved_until = now() + interval '20 minutes',
      updated_at = now()
  where id = $1
    and status = 'published'
    and seller_id <> $2
    and price_kobo > $3
  returning id, seller_id, title, price_kobo
),
ord as (
  insert into orders (
    id, buyer_id, status, gross_kobo, fee_kobo, processing_fee_kobo, net_kobo, fee_version, idempotency_key
  )
  select $5, $2, 'pending_payment', lock.price_kobo, $3, 0, lock.price_kobo - $3, $4, $6
  from lock
  returning id, gross_kobo, fee_kobo, net_kobo
),
item as (
  insert into order_items (id, order_id, artwork_id, seller_id, title, price_kobo)
  select md5(random()::text || clock_timestamp()::text || lock.id), ord.id, lock.id, lock.seller_id, lock.title, lock.price_kobo
  from ord
  join lock on true
  returning id
)
select lock.id as artwork_id, ord.id as order_id, ord.gross_kobo, ord.fee_kobo, ord.net_kobo, lock.title
from lock
join ord on true
`;

/** $1 order id, $2 buyer id, $3 provider ref */
export const CONFIRM_SQL = `
with art as (
  update artworks a
  set status = 'sold',
      sold_order_id = $1,
      reserved_order_id = null,
      reserved_until = null,
      updated_at = now()
  where a.status = 'reserved'
    and a.reserved_order_id = $1
    and exists (
      select 1 from orders o
      where o.id = $1
        and o.status = 'pending_payment'
        and o.buyer_id = $2
    )
  returning a.id as artwork_id, a.seller_id, a.title
),
ord as (
  update orders o
  set status = 'paid',
      paid_at = now()
  from art
  where o.id = $1
    and o.status = 'pending_payment'
    and o.buyer_id = $2
  returning o.id, o.buyer_id, o.gross_kobo, o.fee_kobo, o.net_kobo, o.fee_version
),
pay as (
  insert into payments (id, order_id, status, amount_kobo, provider, provider_ref, verified_at)
  select md5(random()::text || clock_timestamp()::text || 'pay' || ord.id), ord.id, 'verified', ord.gross_kobo, 'paystack', $3, now()
  from ord
  returning id
),
comm as (
  insert into commissions (id, order_id, seller_id, fee_kobo, fee_version)
  select md5(random()::text || clock_timestamp()::text || 'fee' || ord.id), ord.id, art.seller_id, ord.fee_kobo, ord.fee_version
  from ord
  join art on true
  where ord.fee_kobo > 0
  returning id
),
led_fee as (
  insert into ledger_entries (id, order_id, user_id, entry_type, amount_kobo)
  select md5(random()::text || clock_timestamp()::text || 'lf' || ord.id), ord.id, null, 'platform_fee', ord.fee_kobo
  from ord
  where ord.fee_kobo > 0
  returning id
),
led_net as (
  insert into ledger_entries (id, order_id, user_id, entry_type, amount_kobo)
  select md5(random()::text || clock_timestamp()::text || 'ln' || ord.id), ord.id, art.seller_id, 'seller_net', ord.net_kobo
  from ord
  join art on true
  returning id
),
note_b as (
  insert into notifications (id, user_id, title, body)
  select md5(random()::text || clock_timestamp()::text || 'nb' || ord.id), ord.buyer_id,
    'Purchase confirmed',
    'Payment for ' || art.title || ' was verified. This work is now yours.'
  from ord
  join art on true
  returning id
),
note_s as (
  insert into notifications (id, user_id, title, body)
  select md5(random()::text || clock_timestamp()::text || 'ns' || art.artwork_id), art.seller_id,
    'Artwork sold',
    case
      when ord.fee_kobo > 0 then art.title || ' sold. Net earnings were recorded after the studio fee.'
      else art.title || ' sold. 100% of the sale was credited to your earnings.'
    end
  from art
  join ord on true
  returning id
)
select art.artwork_id, art.title, art.seller_id, ord.gross_kobo, ord.fee_kobo, ord.net_kobo
from art
join ord on true
`;

/** $1 order id, $2 buyer id */
export const CANCEL_SQL = `
with ord as (
  update orders
  set status = 'failed'
  where id = $1 and buyer_id = $2 and status = 'pending_payment'
  returning id
)
update artworks a
set status = 'published',
    reserved_order_id = null,
    reserved_until = null,
    updated_at = now()
from ord
where a.reserved_order_id = ord.id
  and a.status = 'reserved'
returning a.id
`;

/** $1 order id, $2 reason, $3 actor id, $4 restore artwork */
export const REFUND_SQL = `
with ord as (
  update orders
  set status = 'refunded'
  where id = $1 and status = 'paid'
  returning id, buyer_id, gross_kobo, fee_kobo, net_kobo
),
ref as (
  insert into refunds (id, order_id, amount_kobo, fee_reversed_kobo, reason, actor_id, restore_artwork)
  select md5(random()::text || clock_timestamp()::text || 'rf' || ord.id),
    ord.id, ord.gross_kobo, ord.fee_kobo, $2, $3, $4
  from ord
  returning id
),
led_fee as (
  insert into ledger_entries (id, order_id, user_id, entry_type, amount_kobo)
  select md5(random()::text || clock_timestamp()::text || 'rff' || ord.id),
    ord.id, null, 'platform_fee_reversal', -ord.fee_kobo
  from ord
  where ord.fee_kobo > 0
  returning id
),
led_net as (
  insert into ledger_entries (id, order_id, user_id, entry_type, amount_kobo)
  select md5(random()::text || clock_timestamp()::text || 'rfn' || ord.id),
    ord.id, oi.seller_id, 'seller_net_reversal', -ord.net_kobo
  from ord
  join order_items oi on oi.order_id = ord.id
  returning id
),
note_b as (
  insert into notifications (id, user_id, title, body)
  select md5(random()::text || clock_timestamp()::text || 'rnb' || ord.id), ord.buyer_id,
    'Refund recorded',
    'A sale was refunded and the studio fee was reversed.'
  from ord
  returning id
),
note_s as (
  insert into notifications (id, user_id, title, body)
  select md5(random()::text || clock_timestamp()::text || 'rns' || ord.id), oi.seller_id,
    'Sale refunded',
    'A completed sale was refunded. The earnings entry was reversed.'
  from ord
  join order_items oi on oi.order_id = ord.id
  returning id
),
art as (
  update artworks a
  set status = case when $4::boolean then 'published' else a.status end,
      sold_order_id = case when $4::boolean then null else a.sold_order_id end,
      updated_at = now()
  from ord
  where a.sold_order_id = ord.id
    and a.status = 'sold'
  returning a.id
)
select ord.id as order_id, ord.gross_kobo, ord.fee_kobo, ord.net_kobo
from ord
`;
