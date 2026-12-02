import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SellerJoin } from "@/components/join";
import { Page } from "@/components/market";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useStudio } from "@/components/shell";
import { formatNaira } from "@/lib/marketplace/money";

export const Route = createFileRoute("/register_/seller")({ component: RegisterSeller });

function RegisterSeller() {
  const { user, isPending } = useCurrentUserState();
  const { config, profile } = useStudio();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const signedIn = mounted && Boolean(user) && !isPending;
  return (
    <Page>
      <div className="mx-auto max-w-xl">
        <p className="text-sm text-moss">Sellers</p>
        <h1 className="font-display text-5xl">Open a studio</h1>
        <p className="mt-3 text-muted">
          The current fee is {formatNaira(config.feeKobo)} on each completed sale. You will be asked to accept it. Nothing is pre-selected.
        </p>
        {profile?.role === "seller" ? (
          <p className="mt-6">You already have a studio. <Link to="/seller" className="text-clay">Go to the dashboard</Link></p>
        ) : (
          <div className="mt-8">
            <SellerJoin signedIn={signedIn} />
          </div>
        )}
        <p className="mt-6 text-sm">Only buying? <Link to="/register" activeOptions={{ exact: true }} className="text-clay">Register as a buyer</Link></p>
      </div>
    </Page>
  );
}
