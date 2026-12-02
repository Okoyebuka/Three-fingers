import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { GROK_PROVIDERS, signIn } from "@/lib/auth/client";
import { emailSignIn } from "@/lib/marketplace/email-auth";
import { Page } from "@/components/market";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/login")({
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const { user, isPending } = useCurrentUserState();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const next = typeof window === "undefined" ? "/" : new URLSearchParams(window.location.search).get("next") || "/";
  const dest = next.startsWith("/") && !next.startsWith("//") ? next : "/";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await emailSignIn({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
      });
      void navigate({ href: dest });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
      setBusy(false);
    }
  }

  return (
    <Page>
      <div className="mx-auto max-w-md">
        <h1 className="font-display text-5xl">Sign in</h1>
        <p className="mt-3 text-muted">Email resets are not sent yet. If you are already signed in, change your password from Account.</p>
        {isPending ? <p className="mt-6 text-muted">Checking your session…</p> : null}
        {!isPending && user ? <p className="mt-6">You are signed in. <Link to="/dashboard" className="text-clay">Go to your dashboard</Link></p> : null}
        {!isPending && !user ? (
          <>
            <form onSubmit={onSubmit} className="mt-8 grid gap-3">
              <input className="field" name="email" type="email" autoComplete="email" required placeholder="Email" aria-label="Email" />
              <input className="field" name="password" type="password" autoComplete="current-password" required placeholder="Password" aria-label="Password" />
              {error ? <p className="text-sm text-clay-deep">{error}</p> : null}
              <button className="btn btn-clay" disabled={busy} type="submit">{busy ? "Signing in…" : "Sign in"}</button>
            </form>
            <div className="mt-6 grid gap-2">
              {GROK_PROVIDERS.map((provider) => (
                <button
                  key={provider.providerId}
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void signIn(provider.providerId, { callbackURL: dest })}
                >
                  Continue with {provider.label}
                </button>
              ))}
            </div>
            <p className="mt-6 text-sm">
              New here? <Link to="/register" className="text-clay">Register as a buyer</Link> or <Link to="/register/seller" className="text-clay">open a studio</Link>.
            </p>
          </>
        ) : null}
      </div>
    </Page>
  );
}
