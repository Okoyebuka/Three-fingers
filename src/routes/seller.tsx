import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SellerFrame } from "@/components/market";
import { sellerDashboard } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";

export const Route = createFileRoute("/seller")({ component: SellerHome });

function SellerHome() {
  return (
    <SellerFrame>
      <Overview />
    </SellerFrame>
  );
}

function Overview() {
  const [data, setData] = useState<Awaited<ReturnType<typeof sellerDashboard>> | null>(null);
  useEffect(() => {
    void sellerDashboard().then(setData);
  }, []);
  if (!data) return <p className="text-muted">Loading figures…</p>;
  if (!data.ok) return <p>{data.error}</p>;
  const dash = data.data;
  const tiles = [
    ["Uploaded", String(dash.total)],
    ["Published", String(dash.published)],
    ["Drafts", String(dash.drafts)],
    ["On hold", String(dash.reserved)],
    ["Sold", String(dash.sold)],
    ["Gross sales", formatNaira(dash.grossKobo)],
    ["Fees charged", formatNaira(dash.feesKobo)],
    ["Net earnings", formatNaira(dash.netKobo)],
    ["Pending payouts", formatNaira(dash.pendingPayoutKobo)],
    ["Completed payouts", formatNaira(dash.completedPayoutKobo)],
  ];
  return (
    <div>
      <h1 className="font-display text-5xl">{dash.profile.displayName}</h1>
      <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-3xl border border-line bg-card p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-display text-3xl tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-10 font-display text-3xl">Recent sales</h2>
      <ul className="mt-4 grid gap-2">
        {dash.sales.length === 0 ? <li className="text-muted">No sales yet.</li> : null}
        {dash.sales.map((sale) => (
          <li key={sale.id}>
            <Link to="/orders/$id" params={{ id: sale.id }} className="flex justify-between rounded-2xl border border-line px-4 py-3 text-sm">
              <span>{sale.title}</span>
              <span className="tabular-nums">{sale.status} · {formatNaira(sale.netKobo)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
