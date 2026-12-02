import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Page } from "@/components/market";
import { useStudio } from "@/components/shell";
import { formatNaira, settle } from "@/lib/marketplace/money";

export const Route = createFileRoute("/sell")({ component: Sell });

function Sell() {
  const { config } = useStudio();
  const [price, setPrice] = useState("50000");
  const naira = Number(price);
  const preview = Number.isFinite(naira) && naira > 0 ? settle(Math.round(naira * 100), config.feeKobo) : null;
  return (
    <Page>
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div>
          <p className="text-sm text-moss">For artists</p>
          <h1 className="font-display text-5xl">Open a studio.</h1>
          <p className="mt-4 text-lg text-ink-soft">
            List digital or handmade work. You accept a fee of {formatNaira(config.feeKobo)} on every completed sale before anything goes live. The box is not ticked for you.
          </p>
          <ul className="mt-6 grid gap-3 text-ink-soft">
            <li>Upload images, set a price in naira, and publish or save a draft.</li>
            <li>See gross sales, fees, net earnings, and payout requests from your own records.</li>
            <li>Bank details are stored for payouts and are not printed on the artwork page.</li>
          </ul>
          <Link to="/register/seller" className="btn btn-clay mt-8">Become a seller</Link>
        </div>
        <div className="rounded-3xl border border-line bg-card p-6">
          <h2 className="font-display text-3xl">Fee preview</h2>
          <label className="mt-4 block text-sm font-medium">
            Listed price in naira
            <input className="field mt-2" inputMode="numeric" value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
          {preview?.ok ? (
            <dl className="mt-6 grid gap-2 tabular-nums">
              <div className="flex justify-between"><dt>Buyer pays</dt><dd>{formatNaira(preview.grossKobo)}</dd></div>
              <div className="flex justify-between"><dt>Studio fee</dt><dd>{formatNaira(preview.feeKobo)}</dd></div>
              <div className="flex justify-between font-medium"><dt>You receive</dt><dd>{formatNaira(preview.netKobo)}</dd></div>
            </dl>
          ) : (
            <p className="mt-4 text-sm text-clay-deep">That price is at or below the studio fee, so it cannot be listed.</p>
          )}
          <p className="mt-4 text-sm text-muted">{config.lowValuePolicy}</p>
        </div>
      </div>
    </Page>
  );
}
