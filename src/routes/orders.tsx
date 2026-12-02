import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Page, RequireAccount } from "@/components/market";
import { listMyOrders } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";

export const Route = createFileRoute("/orders")({ component: OrdersPage });

function OrdersPage() {
  return <RequireAccount><OrdersInner /></RequireAccount>;
}

function OrdersInner() {
  const [orders, setOrders] = useState<Awaited<ReturnType<typeof listMyOrders>> | null>(null);
  useEffect(() => {
    void listMyOrders().then(setOrders);
  }, []);
  const pending = orders?.filter((order) => order.status === "pending_payment") ?? [];
  return (
    <Page>
      <h1 className="font-display text-5xl">Orders</h1>
      {pending.length > 0 ? (
        <p className="mt-3 max-w-xl text-sm text-muted">
          {pending.length === 1 ? "One work is held for you." : `${pending.length} works are held for you.`} Pay each checkout before the hold ends, or the piece returns to the wall.
        </p>
      ) : null}
      <div className="mt-8 grid gap-4">
        {orders?.length === 0 ? <p className="text-muted">No orders yet.</p> : null}
        {orders?.map((order) =>
          order.status === "pending_payment" ? (
            <Link key={order.id} to="/checkout/$orderId" params={{ orderId: order.id }} className="flex items-center gap-4 rounded-3xl border border-clay/40 bg-card p-4">
              {order.imageUrl ? <img src={order.imageUrl} alt="" className="h-20 w-16 rounded-xl object-cover" /> : null}
              <div className="min-w-0 flex-1">
                <p className="font-display text-2xl">{order.title}</p>
                <p className="text-sm text-muted">Awaiting payment · {formatNaira(order.grossKobo)}</p>
              </div>
              <span className="btn btn-clay shrink-0">Pay</span>
            </Link>
          ) : (
            <Link key={order.id} to="/orders/$id" params={{ id: order.id }} className="flex items-center gap-4 rounded-3xl border border-line bg-card p-4">
              {order.imageUrl ? <img src={order.imageUrl} alt="" className="h-20 w-16 rounded-xl object-cover" /> : null}
              <div>
                <p className="font-display text-2xl">{order.title}</p>
                <p className="text-sm text-muted capitalize">{order.status.replaceAll("_", " ")} · {formatNaira(order.grossKobo)}</p>
              </div>
            </Link>
          ),
        )}
      </div>
    </Page>
  );
}
