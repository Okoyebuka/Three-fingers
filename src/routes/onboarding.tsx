import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BuyerJoin, SellerJoin } from "@/components/join";
import { Page, RequireAccount } from "@/components/market";
import { useStudio } from "@/components/shell";

export const Route = createFileRoute("/onboarding")({ component: Onboarding });

function Onboarding() {
  const { profile, ready } = useStudio();
  const [role, setRole] = useState<"buyer" | "seller" | "">("");
  if (ready && profile) {
    return (
      <RequireAccount>
        <Page>
          <h1 className="font-display text-4xl">Your profile is ready</h1>
          {profile.role === "seller" ? (
            <Link to="/seller" className="btn btn-clay mt-6">Continue</Link>
          ) : (
            <Link to="/dashboard" className="btn btn-clay mt-6">Continue</Link>
          )}
        </Page>
      </RequireAccount>
    );
  }
  return (
    <Page>
      <div className="mx-auto max-w-xl">
        <h1 className="font-display text-5xl">Finish your profile</h1>
        <p className="mt-3 text-muted">Signed-in visitors still choose buyer or seller. The role is stored on the server, not in the browser.</p>
        <div className="mt-6 flex gap-3">
          <button type="button" className={role === "buyer" ? "btn btn-ink" : "btn btn-ghost"} onClick={() => setRole("buyer")}>I want to collect</button>
          <button type="button" className={role === "seller" ? "btn btn-ink" : "btn btn-ghost"} onClick={() => setRole("seller")}>I want to sell</button>
        </div>
        <div className="mt-8">
          {role === "buyer" ? <BuyerJoin signedIn /> : null}
          {role === "seller" ? <SellerJoin signedIn /> : null}
        </div>
      </div>
    </Page>
  );
}
