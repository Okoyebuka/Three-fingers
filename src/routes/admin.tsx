import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Page, RequireAccount } from "@/components/market";
import { useStudio } from "@/components/shell";
import {
  adminOverview,
  activateConfiguredAdmin,
  closeReport,
  deleteSampleArtwork,
  moderateArtwork,
  refundOrder,
  setSellerStatus,
  settlePayout,
  updateSettings,
} from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";

export const Route = createFileRoute("/admin")({ component: AdminPage });

function AdminPage() {
  return (
    <RequireAccount>
      <Admin />
    </RequireAccount>
  );
}

function Admin() {
  const studio = useStudio();
  const [data, setData] = useState<Awaited<ReturnType<typeof adminOverview>> | null>(null);
  const [message, setMessage] = useState("");
  const [refundFor, setRefundFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [restore, setRestore] = useState(true);

  function load() {
    if (!studio.profile?.isAdmin) return;
    void adminOverview()
      .then(setData)
      .catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Could not open the desk."));
  }
  useEffect(load, [studio.profile?.isAdmin]);

  if (!studio.profile) return null;
  if (!studio.profile.isAdmin) {
    return (
      <Page>
        <h1 className="font-display text-5xl">Curator desk</h1>
        <p className="mt-3 max-w-lg text-muted">Administrator access is reserved for the verified owner email configured by the site operator. Public visitors cannot claim this desk.</p>
        <button
          type="button"
          className="btn btn-ink mt-6"
          onClick={() => void activateConfiguredAdmin().then((result) => {
            setMessage(result.ok ? "Owner administrator access activated." : result.error);
            if (result.ok) studio.refresh();
          }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Could not activate administrator access."))}
        >
          Activate owner access
        </button>
        {message ? <p className="mt-3 text-sm">{message}</p> : null}
      </Page>
    );
  }
  if (!data) return <Page><p className="text-muted">Loading the desk…</p></Page>;
  if (!data.ok) return <Page><p>{data.error}</p></Page>;
  const desk = data.data;

  function onSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void updateSettings({
      data: {
        feeNaira: Number(form.get("fee")),
        minAge: Number(form.get("minAge")),
        reviewRequired: form.get("review") === "on",
        approvalRequired: form.get("approval") === "on",
        contactEmail: String(form.get("email") ?? ""),
        contactPhone: String(form.get("phone") ?? ""),
        contactAddress: String(form.get("address") ?? ""),
      },
    }).then((result) => {
      setMessage(result.ok ? "Settings saved. Sellers must accept a changed fee." : result.error);
      if (result.ok) load();
    });
  }

  return (
    <Page>
      <h1 className="font-display text-5xl">Curator desk</h1>
      <p className="mt-2 text-sm text-muted tabular-nums">
        {desk.sales} verified sales · {formatNaira(desk.volumeKobo)} · {desk.published} published · {desk.openReports} open reports
      </p>
      {message ? <p className="mt-3 text-sm">{message}</p> : null}

      <h2 className="mt-10 font-display text-3xl">Settings</h2>
      <form onSubmit={onSettings} className="mt-4 grid max-w-xl gap-3">
        <label className="text-sm">Fee in naira<input className="field mt-1" name="fee" defaultValue={desk.config.feeKobo / 100} /></label>
        <label className="text-sm">Minimum age<input className="field mt-1" name="minAge" defaultValue={desk.config.minAge} /></label>
        <label className="flex gap-2 text-sm"><input type="checkbox" name="review" defaultChecked={desk.config.reviewRequired} /> Require artwork review</label>
        <label className="flex gap-2 text-sm"><input type="checkbox" name="approval" defaultChecked={desk.config.approvalRequired} /> Require seller approval</label>
        <input className="field" name="email" defaultValue={desk.config.contactEmail} aria-label="Contact email" />
        <input className="field" name="phone" defaultValue={desk.config.contactPhone} aria-label="Contact phone" />
        <input className="field" name="address" defaultValue={desk.config.contactAddress} aria-label="Contact address" />
        <button className="btn btn-ink" type="submit">Save settings</button>
      </form>

      <h2 className="mt-10 font-display text-3xl">People</h2>
      <ul className="mt-4 grid gap-2 text-sm">
        {desk.users.map((person) => (
          <li key={person.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line px-3 py-2">
            <span>{person.display_name} · {person.role} · {person.seller_status}{person.is_sample ? " · sample" : ""}{person.email ? ` · ${person.email}` : ""}</span>
            {person.role === "seller" ? (
              <span className="flex gap-2">
                <button type="button" className="underline" onClick={() => void setSellerStatus({ data: { userId: person.user_id, status: "approved" } }).then(load)}>Approve</button>
                <button type="button" className="underline" onClick={() => void setSellerStatus({ data: { userId: person.user_id, status: "suspended" } }).then(load)}>Suspend</button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      <h2 className="mt-10 font-display text-3xl">Works and sample image management</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Sample works can be permanently removed only when they have no order history or reviews. Genuine seller listings are protected. Removing a work also removes its gallery image records, favorites, cart entries, reports, and inquiries.
      </p>
      <ul className="mt-4 grid gap-3 text-sm">
        {desk.works.map((work) => (
          <li key={work.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line px-3 py-3">
            <img src={work.image_url} alt="" className="h-20 w-16 shrink-0 object-cover" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{work.title}{work.is_sample ? " · sample" : ""}</p>
              <p className="text-muted">{work.seller} · {work.status} · {formatNaira(work.priceKobo)}</p>
            </div>
            <span className="flex flex-wrap gap-3">
              <button type="button" className="underline" onClick={() => void moderateArtwork({ data: { id: work.id, action: "publish" } }).then(load)}>Publish</button>
              <button type="button" className="underline" onClick={() => void moderateArtwork({ data: { id: work.id, action: "reject" } }).then(load)}>Reject</button>
              <button type="button" className="underline" onClick={() => void moderateArtwork({ data: { id: work.id, action: "feature" } }).then(load)}>Feature</button>
              {work.is_sample ? (
                <button
                  type="button"
                  className="font-medium text-clay-deep underline"
                  onClick={() => {
                    if (!window.confirm(`Permanently remove the sample artwork “${work.title}”? This cannot be undone.`)) return;
                    void deleteSampleArtwork({ data: { id: work.id } }).then((result) => {
                      setMessage(result.ok ? `Removed sample artwork: ${work.title}.` : result.error);
                      if (result.ok) load();
                    }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Could not remove this artwork."));
                  }}
                >
                  Remove sample
                </button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>

      <h2 className="mt-10 font-display text-3xl">Orders</h2>
      <ul className="mt-4 grid gap-3 text-sm">
        {desk.orders.map((order) => (
          <li key={order.id} className="rounded-2xl border border-line px-3 py-3">
            <p>{order.title} · {order.buyer} · {order.status} · {formatNaira(order.grossKobo)} · fee {formatNaira(order.feeKobo)}</p>
            {order.status === "paid" && refundFor === order.id ? (
              <form
                className="mt-3 grid gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const trimmed = reason.trim();
                  if (trimmed.length < 4) {
                    setMessage("Add a short refund reason.");
                    return;
                  }
                  void refundOrder({ data: { orderId: order.id, reason: trimmed, restore } }).then((result) => {
                    setMessage(result.ok ? "Refund recorded. The studio fee was reversed." : result.error);
                    if (result.ok) {
                      setRefundFor(null);
                      setReason("");
                      load();
                    }
                  });
                }}
              >
                <label className="text-sm">
                  Reason
                  <input className="field mt-1" value={reason} onChange={(event) => setReason(event.target.value)} required />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={restore} onChange={(event) => setRestore(event.target.checked)} />
                  Put the artwork back on sale
                </label>
                <div className="flex gap-2">
                  <button className="btn btn-ink" type="submit">Record refund</button>
                  <button className="btn btn-ghost" type="button" onClick={() => setRefundFor(null)}>Cancel</button>
                </div>
              </form>
            ) : null}
            {order.status === "paid" && refundFor !== order.id ? (
              <button type="button" className="mt-2 underline" onClick={() => { setRefundFor(order.id); setReason(""); }}>
                Refund
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      <h2 className="mt-10 font-display text-3xl">Payouts</h2>
      <ul className="mt-4 grid gap-3 text-sm">
        {desk.payouts.map((payout) => (
          <li key={payout.id} className="rounded-2xl border border-line px-3 py-3">
            <p>{payout.seller} · {formatNaira(payout.amountKobo)} · {payout.status}</p>
            <p className="text-muted">{payout.bankName} · {payout.bankAccountName} · {payout.bankAccountNumber}</p>
            {payout.status === "pending" ? (
              <span className="mt-2 flex gap-3">
                <button type="button" className="underline" onClick={() => void settlePayout({ data: { id: payout.id, status: "completed" } }).then(load)}>Mark sent</button>
                <button type="button" className="underline" onClick={() => void settlePayout({ data: { id: payout.id, status: "rejected" } }).then(load)}>Reject</button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      <h2 className="mt-10 font-display text-3xl">Reports</h2>
      <ul className="mt-4 grid gap-2 text-sm">
        {desk.reports.map((report) => (
          <li key={report.id} className="flex justify-between gap-3">
            <span>{report.reason}</span>
            {report.status === "open" ? <button type="button" className="underline" onClick={() => void closeReport({ data: report.id }).then(load)}>Close</button> : null}
          </li>
        ))}
      </ul>

      <h2 className="mt-10 font-display text-3xl">Audit</h2>
      <ul className="mt-4 grid gap-1 text-xs text-muted">
        {desk.logs.map((log, index) => (
          <li key={`${log.created_at}-${index}`}>{log.created_at} · {log.action} · {log.detail}</li>
        ))}
      </ul>
    </Page>
  );
}
