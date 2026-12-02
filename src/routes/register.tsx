import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BuyerJoin } from "@/components/join";
import { Page } from "@/components/market";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/register")({ component: Register });

function Register() {
  const { user, isPending } = useCurrentUserState();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <Page>
      <div className="mx-auto max-w-xl">
        <p className="text-sm text-moss">Buyers</p>
        <h1 className="font-display text-5xl">Create an account</h1>
        <p className="mt-3 text-muted">We ask for a name, a city, and your age. We do not ask for bank details.</p>
        <div className="mt-8">
          <BuyerJoin signedIn={mounted && Boolean(user) && !isPending} />
        </div>
        <p className="mt-6 text-sm">Selling instead? <Link to="/register/seller" className="text-clay">Open a studio</Link></p>
      </div>
    </Page>
  );
}
