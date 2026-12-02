import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { formatNaira, purchaseBlock, settle } from "./money.ts";
import { buildBrowseQuery, nextCursor } from "./browse.ts";
import { CANCEL_SQL, CONFIRM_SQL, REFUND_SQL, RESERVE_SQL } from "./trade-sql.ts";

describe("naira settlement", () => {
  it("gives the artist 100% of the sale with no post-sale fee", () => {
    const price = 5_000_000;
    const fee = 0;
    const result = settle(price, fee);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.netKobo, 5_000_000);
    assert.equal(formatNaira(price), "₦50,000");
    assert.equal(formatNaira(fee), "₦0");
    assert.equal(formatNaira(result.netKobo), "₦50,000");
  });

  it("blocks invalid prices and self-purchases without checking studio fee agreements", () => {
    assert.equal(
      purchaseBlock({
        priceKobo: 0,
        feeKobo: 0,
        agreementFeeKobo: null,
        sellerStatus: "approved",
        buyerIsSeller: false,
        status: "published",
      }),
      "This work has an invalid price.",
    );
    assert.equal(
      purchaseBlock({
        priceKobo: 500_000,
        feeKobo: 0,
        agreementFeeKobo: null,
        sellerStatus: "approved",
        buyerIsSeller: false,
        status: "published",
      }),
      null,
    );
    assert.match(
      purchaseBlock({
        priceKobo: 5_000_000,
        feeKobo: 0,
        agreementFeeKobo: null,
        sellerStatus: "approved",
        buyerIsSeller: true,
        status: "published",
      }) ?? "",
      /own artwork/,
    );
  });
});

describe("sale integrity", () => {
  it("sells a work once, credits 100% to the artist, and can refund it", async () => {
    const db = new PGlite();
    await db.waitReady;
    const schema = readFileSync(new URL("../../../migrations/0002_marketplace.sql", import.meta.url), "utf8");
    await db.exec(schema);
    await db.exec(`
      insert into categories (id, slug, name) values ('cat_digital', 'digital', 'Digital Art');
      insert into profiles (user_id, role, username, first_name, last_name, display_name, location, seller_status)
      values
        ('seller', 'seller', 'ada', 'Ada', 'Okoye', 'Ada Okoye', 'Lagos', 'approved'),
        ('buyer_a', 'buyer', 'tunde', 'Tunde', 'Bello', 'Tunde Bello', 'Abuja', 'none'),
        ('buyer_b', 'buyer', 'zainab', 'Zainab', 'Ali', 'Zainab Ali', 'Kano', 'none');
      insert into artworks (id, seller_id, category_id, title, description, price_kobo, location, image_url, status, rights_confirmed)
      values
        ('work', 'seller', 'cat_digital', 'Lagoon', 'Night water', 5000000, 'Lagos', '/art/lagoon.jpg', 'published', true),
        ('cheap', 'seller', 'cat_digital', 'Sketch', 'Small study', 700000, 'Lagos', '/art/studio.jpg', 'published', true);
    `);

    const reserved = await db.query<{
      order_id: string;
      gross_kobo: number;
      fee_kobo: number;
      net_kobo: number;
    }>(RESERVE_SQL, ["work", "buyer_a", 0, "2026.3", "ord_1", "idem_1"]);
    assert.equal(reserved.rows.length, 1);
    assert.equal(Number(reserved.rows[0].gross_kobo), 5_000_000);
    assert.equal(Number(reserved.rows[0].fee_kobo), 0);
    assert.equal(Number(reserved.rows[0].net_kobo), 5_000_000);

    const raced = await db.query(RESERVE_SQL, ["work", "buyer_b", 0, "2026.3", "ord_2", "idem_2"]);
    assert.equal(raced.rows.length, 0, "a second buyer must not reserve a held work");

    const paid = await db.query<{ fee_kobo: number; net_kobo: number }>(CONFIRM_SQL, [
      "ord_1",
      "buyer_a",
      "studio_ref_1",
    ]);
    assert.equal(paid.rows.length, 1);
    assert.equal(Number(paid.rows[0].fee_kobo), 0);
    assert.equal(Number(paid.rows[0].net_kobo), 5_000_000);

    const again = await db.query(CONFIRM_SQL, ["ord_1", "buyer_a", "studio_ref_1b"]);
    assert.equal(again.rows.length, 0, "a repeated verification must not sell twice");

    const payments = await db.query<{ n: number }>("select count(*)::int as n from payments");
    const commissions = await db.query<{ n: number }>("select count(*)::int as n from commissions");
    const ledger = await db.query<{ entry_type: string; amount_kobo: number }>(
      "select entry_type, amount_kobo from ledger_entries order by entry_type",
    );
    assert.equal(Number(payments.rows[0].n), 1);
    assert.equal(Number(commissions.rows[0].n), 0);
    assert.deepEqual(
      ledger.rows.map((row) => [row.entry_type, Number(row.amount_kobo)]),
      [["seller_net", 5_000_000]],
    );

    const status = await db.query<{ status: string }>("select status from artworks where id = 'work'");
    assert.equal(status.rows[0].status, "sold");

    const refund = await db.query(REFUND_SQL, ["ord_1", "Buyer changed their mind", "admin", true]);
    assert.equal(refund.rows.length, 1);
    const after = await db.query<{ status: string; sold_order_id: string | null }>(
      "select status, sold_order_id from artworks where id = 'work'",
    );
    assert.equal(after.rows[0].status, "published");
    assert.equal(after.rows[0].sold_order_id, null);
    const balance = await db.query<{ bal: number }>(
      "select coalesce(sum(amount_kobo), 0)::int as bal from ledger_entries where user_id = 'seller'",
    );
    assert.equal(Number(balance.rows[0].bal), 0);

    const { text, params } = buildBrowseQuery({ status: "published", limit: 8, sort: "newest" });
    const listed = await db.query<{ id: string; created_at: string; price_kobo: number; fav_count: number }>(
      text,
      params,
    );
    assert.deepEqual(
      listed.rows.map((row) => row.id).sort(),
      ["cheap", "work"],
    );
    const cursor = nextCursor("newest", listed.rows[0]);
    const page = buildBrowseQuery({ status: "published", limit: 8, sort: "newest", cursor });
    const rest = await db.query<{ id: string }>(page.text, page.params);
    assert.equal(rest.rows.some((row) => row.id === listed.rows[0].id), false);

    await db.close();
  });

  it("releases a work when payment fails", async () => {
    const db = new PGlite();
    await db.waitReady;
    const schema = readFileSync(new URL("../../../migrations/0002_marketplace.sql", import.meta.url), "utf8");
    await db.exec(schema);
    await db.exec(`
      insert into categories (id, slug, name) values ('cat_handmade', 'handmade', 'Handmade');
      insert into profiles (user_id, role, username, first_name, last_name, display_name, location, seller_status)
      values
        ('seller', 'seller', 'ngozi', 'Ngozi', 'Eze', 'Ngozi Eze', 'Enugu', 'approved'),
        ('buyer', 'buyer', 'ife', 'Ife', 'Nwosu', 'Ife Nwosu', 'Enugu', 'none');
      insert into artworks (id, seller_id, category_id, title, description, price_kobo, location, image_url, status, rights_confirmed)
      values ('pot', 'seller', 'cat_handmade', 'Vessel', 'Clay', 2000000, 'Enugu', '/art/vessels.jpg', 'published', true);
    `);
    await db.query(RESERVE_SQL, ["pot", "buyer", 700_000, "2026.1", "ord_p", "idem_p"]);
    const cancelled = await db.query<{ id: string }>(CANCEL_SQL, ["ord_p", "buyer"]);
    assert.equal(cancelled.rows.length, 1);
    const art = await db.query<{ status: string }>("select status from artworks where id = 'pot'");
    assert.equal(art.rows[0].status, "published");
    const again = await db.query(RESERVE_SQL, ["pot", "buyer", 700_000, "2026.1", "ord_p2", "idem_p2"]);
    assert.equal(again.rows.length, 1);
    await db.close();
  });
});
