import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Page, RequireAccount } from "@/components/market";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { cancelPayment, confirmPayment, getOrder } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";
import type { OrderReceipt } from "@/lib/marketplace/types";

export const Route = createFileRoute("/checkout/$orderId")({ component: CheckoutPage });

function CheckoutPage() {
  const { orderId } = Route.useParams();
  return (
    <RequireAccount>
      <CheckoutInner orderId={orderId} />
    </RequireAccount>
  );
}

function makePaystackReference(orderId: string): string {
  const cleanId = orderId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60) || "order";
  return `tf_${cleanId}_${Date.now()}`;
}

function CheckoutInner({ orderId }: { orderId: string }) {
  const navigate = useNavigate();
  const { user } = useCurrentUserState();
  const [order, setOrder] = useState<OrderReceipt | null>(null);
  const [email, setEmail] = useState(user?.primaryEmail ?? "");
  const [error, setError] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [busy, setBusy] = useState(false);
  const verifiedRef = useRef<string | null>(null);

  useEffect(() => {
    if (user?.primaryEmail && !email) {
      setEmail(user.primaryEmail);
    }
  }, [user?.primaryEmail, email]);

  useEffect(() => {
    void getOrder({ data: orderId }).then((result) => {
      if (result.ok) setOrder(result.data);
      else setError(result.error);
    });
  }, [orderId]);

  useEffect(() => {
    if (typeof window === "undefined" || !order || order.status !== "pending_payment") return;
    const params = new URLSearchParams(window.location.search);
    const callbackRef = (params.get("reference") ?? params.get("trxref") ?? "").trim();
    if (!callbackRef || verifiedRef.current === callbackRef) return;
    verifiedRef.current = callbackRef;

    let cancelled = false;
    setBusy(true);
    setError("");
    setStatusNote("Verifying your Paystack payment…");

    void (async () => {
      try {
        const verifyRes = await fetch(`/api/paystack/verify?reference=${encodeURIComponent(callbackRef)}`);
        const verifyJson = (await verifyRes.json().catch(() => null)) as {
          ok?: boolean;
          verified?: boolean;
          gateway_response?: string;
          error?: string;
        } | null;

        if (!verifyRes.ok || !verifyJson?.ok) {
          throw new Error(verifyJson?.error || "Could not verify payment with Paystack.");
        }
        if (!verifyJson.verified) {
          throw new Error(verifyJson.gateway_response || "Payment was not completed on Paystack.");
        }

        const result = await confirmPayment({ data: { orderId, reference: callbackRef } });
        if (cancelled) return;
        if (!result.ok) {
          setError(result.error);
          setStatusNote("");
          setBusy(false);
          return;
        }
        sessionStorage.removeItem(`tf-idem-${result.data.artworkId}`);
        void navigate({ to: "/orders/$id", params: { id: orderId } });
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Payment verification failed.");
        setStatusNote("");
        setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [order, orderId, navigate]);

  async function handlePayWithPaystack() {
    if (!order) return;
    const payerEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
      setError("Enter a valid email address for your Paystack receipt.");
      return;
    }

    setBusy(true);
    setError("");
    setStatusNote("Redirecting to Paystack Test Checkout…");

    try {
      const reference = makePaystackReference(order.id);
      const callbackUrl = `${window.location.origin}/checkout/${encodeURIComponent(order.id)}`;
      const res = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount_kobo: order.grossKobo,
          email: payerEmail,
          reference,
          callback_url: callbackUrl,
          orderId: order.id,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        authorization_url?: string;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok || !json.authorization_url) {
        throw new Error(json?.error || "Could not start Paystack checkout.");
      }

      window.location.assign(json.authorization_url);
    } catch (err) {
      setBusy(false);
      setStatusNote("");
      setError(err instanceof Error ? err.message : "Could not connect to Paystack.");
    }
  }

  if (error && !order) return <Page><p className="text-clay-deep">{error}</p></Page>;
  if (!order) return <Page><p className="text-muted">Opening checkout…</p></Page>;

  return (
    <Page>
      <div className="mx-auto max-w-xl rounded-3xl border border-line bg-card p-6">
        <p className="text-sm text-moss">Studio checkout · Paystack Test Mode</p>
        <h1 className="font-display text-4xl">{order.title}</h1>
        {order.imageUrl ? <img src={order.imageUrl} alt="" className="mt-4 aspect-[4/5] w-full rounded-2xl object-cover" /> : null}
        <dl className="mt-6 grid gap-2 tabular-nums">
          <Row label="You pay" value={formatNaira(order.grossKobo)} />
          <Row label="Studio fee" value={formatNaira(order.feeKobo)} />
          <Row label="Payment processing" value={formatNaira(order.processingKobo)} />
          <Row label="Artist receives" value={formatNaira(order.netKobo)} />
        </dl>
        <p className="mt-4 text-sm text-muted">
          You will be redirected to Paystack (Test Mode) to authorize payment. The work is marked sold only after Paystack verifies the transaction on callback.
        </p>
        <p className="mt-2 text-sm capitalize">Status: {order.status.replaceAll("_", " ")}</p>
        {order.status === "pending_payment" && !user?.primaryEmail ? (
          <label className="mt-4 block text-sm">
            Receipt email
            <input
              type="email"
              className="field mt-1"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>
        ) : null}
        {statusNote ? <p className="mt-3 text-sm text-moss">{statusNote}</p> : null}
        {error ? <p className="mt-3 text-sm text-clay-deep">{error}</p> : null}
        {order.status === "pending_payment" ? (
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-clay"
              disabled={busy}
              onClick={() => void handlePayWithPaystack()}
            >
              {busy ? "Processing…" : `Pay with Paystack (${formatNaira(order.grossKobo)})`}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={() => void cancelPayment({ data: orderId }).then(() => navigate({ to: "/artwork/$id", params: { id: order.artworkId } }))}
            >
              Cancel payment
            </button>
          </div>
        ) : (
          <Link to="/orders/$id" params={{ id: order.id }} className="btn btn-ink mt-6">View receipt</Link>
        )}
      </div>
    </Page>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4 text-sm"><dt>{label}</dt><dd>{value}</dd></div>;
}
