import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SellerFrame } from "@/components/market";
import { listMyPayouts, requestPayout, sellerDashboard } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";

export const Route = createFileRoute("/seller_/earnings")({ component: EarningsPage });

function EarningsPage() {
  return <SellerFrame><Earnings /></SellerFrame>;
}

function Earnings() {
  const [dash, setDash] = useState<Awaited<ReturnType<typeof sellerDashboard>> | null>(null);
  const [payouts, setPayouts] = useState<Awaited<ReturnType<typeof listMyPayouts>>>([]);
  const [message, setMessage] = useState("");

  function load() {
    void sellerDashboard().then(setDash);
    void listMyPayouts().then(setPayouts);
  }
  useEffect(load, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(new FormData(event.currentTarget).get("amount"));
    void requestPayout({ data: { amountNaira: amount } }).then((result) => {
      setMessage(result.ok ? "Payout requested. A curator marks the transfer when it is sent." : result.error);
      if (result.ok) load();
    });
  }

  const available = dash?.ok ? dash.data.availableKobo : 0;
  return (
    <div>
      <h1 className="font-display text-5xl">Earnings</h1>
      <p className="mt-3 max-w-xl text-muted">
        Available balance is net ledger earnings minus payouts already requested or completed. Funds are not released until a curator records the transfer.
      </p>
      <p className="mt-6 font-display text-4xl tabular-nums">{formatNaira(available)}</p>
      <p className="text-sm text-muted">Available to request</p>
      <form onSubmit={onSubmit} className="mt-6 flex flex-wrap gap-3">
        <input className="field max-w-48" name="amount" inputMode="numeric" placeholder="Amount in naira" aria-label="Payout amount in naira" />
        <button className="btn btn-clay" type="submit">Request payout</button>
      </form>
      {message ? <p className="mt-3 text-sm">{message}</p> : null}
      <ul className="mt-8 grid gap-2">
        {payouts.map((payout) => (
          <li key={payout.id} className="flex justify-between rounded-2xl border border-line px-4 py-3 text-sm">
            <span className="tabular-nums">{formatNaira(payout.amountKobo)}</span>
            <span className="capitalize">{payout.status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
