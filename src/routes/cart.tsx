import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Page, RequireAccount } from "@/components/market";
import { checkoutCart, listCart, removeFromCart } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";
import type { ArtCard } from "@/lib/marketplace/types";

export const Route = createFileRoute("/cart")({ component: CartPage });

function CartPage() {
  return (
    <RequireAccount>
      <CartInner />
    </RequireAccount>
  );
}

function CartInner() {
  const navigate = useNavigate();
  const [items, setItems] = useState<ArtCard[] | null>(null);
  const [error, setError] = useState("");
  const [holds, setHolds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function load() {
    void listCart().then(setItems);
  }
  useEffect(load, []);

  const available = (items ?? []).filter((item) => item.status === "published");
  const total = available.reduce((sum, item) => sum + item.priceKobo, 0);

  return (
    <Page>
      <h1 className="font-display text-5xl">Cart</h1>
      <p className="mt-3 max-w-xl text-sm text-muted">
        Each work is reserved on its own. Checkout holds it for about 20 minutes, then you confirm payment on the server.
      </p>
      {items === null ? <p className="mt-6 text-muted">Loading…</p> : null}
      {items?.length === 0 && holds.length === 0 ? (
        <p className="mt-6 text-muted">Your cart is empty. <Link to="/explore" className="text-clay">Explore the wall</Link></p>
      ) : null}
      <div className="mt-8 grid gap-4">
        {items?.map((item) => (
          <div key={item.id} className="flex gap-4 rounded-3xl border border-line bg-card p-3">
            <Link to="/artwork/$id" params={{ id: item.id }} className="shrink-0">
              <img src={item.imageUrl} alt="" className="h-28 w-20 rounded-2xl object-cover" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link to="/artwork/$id" params={{ id: item.id }} className="font-display text-2xl">{item.title}</Link>
              <p className="text-sm text-muted">{item.sellerName} · {formatNaira(item.priceKobo)}</p>
              {item.status !== "published" ? <p className="mt-1 text-sm text-clay-deep">No longer available.</p> : null}
              <button
                type="button"
                className="btn btn-ghost mt-3"
                onClick={() => void removeFromCart({ data: item.id }).then(load)}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
      {error ? <p className="mt-4 text-sm text-clay-deep">{error}</p> : null}
      {holds.length > 0 ? (
        <div className="mt-4 grid gap-2">
          <p className="text-sm">These works are held. Pay each one before the hold ends.</p>
          {holds.map((orderId, index) => (
            <Link key={orderId} to="/checkout/$orderId" params={{ orderId }} className="text-sm text-clay">
              Open checkout {index + 1}
            </Link>
          ))}
          <Link to="/orders" className="text-sm text-clay">See all orders</Link>
        </div>
      ) : null}
      {available.length ? (
        <div className="mt-8">
          <p className="tabular-nums">Available now: {formatNaira(total)}</p>
          <button
            type="button"
            className="btn btn-clay mt-4"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError("");
              void checkoutCart({ data: { idempotencyKey: crypto.randomUUID() } }).then((result) => {
                setBusy(false);
                if (!result.ok) {
                  setError(result.error);
                  load();
                  return;
                }
                const { orders, errors } = result.data;
                if (errors.length === 0 && orders.length === 1) {
                  void navigate({ to: "/checkout/$orderId", params: { orderId: orders[0] } });
                  return;
                }
                if (errors.length === 0) {
                  void navigate({ to: "/orders" });
                  return;
                }
                setHolds(orders);
                setError(errors.join(" "));
                load();
              });
            }}
          >
            {busy ? "Reserving…" : available.length > 1 ? `Checkout ${available.length} works` : "Checkout"}
          </button>
        </div>
      ) : null}
    </Page>
  );
}
