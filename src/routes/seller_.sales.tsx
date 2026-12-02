import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SellerFrame } from "@/components/market";
import { listInquiries, replyToInquiry, sellerDashboard } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";

export const Route = createFileRoute("/seller_/sales")({ component: SalesPage });

function SalesPage() {
  return <SellerFrame><Sales /></SellerFrame>;
}

function Sales() {
  const [dash, setDash] = useState<Awaited<ReturnType<typeof sellerDashboard>> | null>(null);
  const [notes, setNotes] = useState<Awaited<ReturnType<typeof listInquiries>>>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  function loadNotes() {
    void listInquiries().then(setNotes);
  }

  useEffect(() => {
    void sellerDashboard().then(setDash);
    loadNotes();
  }, []);

  return (
    <div>
      <h1 className="font-display text-5xl">Sales and notes</h1>
      <ul className="mt-6 grid gap-3">
        {dash?.ok && dash.data.sales.length === 0 ? <li className="text-muted">No transactions yet.</li> : null}
        {dash?.ok
          ? dash.data.sales.map((sale) => (
              <li key={sale.id} className="rounded-2xl border border-line px-4 py-3 text-sm">
                <span className="font-medium">{sale.title}</span>
                <span className="mt-1 block text-muted capitalize">
                  {sale.status.replaceAll("_", " ")} · buyer paid {formatNaira(sale.grossKobo)} · your net {formatNaira(sale.netKobo)}
                </span>
              </li>
            ))
          : null}
      </ul>
      <h2 className="mt-10 font-display text-3xl">Messages</h2>
      {message ? <p className="mt-3 text-sm">{message}</p> : null}
      <ul className="mt-4 grid gap-3">
        {notes.length === 0 ? <li className="text-muted">No notes yet.</li> : null}
        {notes.map((note) => (
          <li key={note.id} className="rounded-2xl bg-card px-4 py-3">
            <p className="text-sm text-muted">{note.buyer} on {note.title}</p>
            <p className="mt-1">{note.message}</p>
            {note.reply ? (
              <p className="mt-3 text-sm text-moss">Your reply: {note.reply}</p>
            ) : (
              <form
                className="mt-3 grid gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void replyToInquiry({ data: { id: note.id, reply: drafts[note.id] ?? "" } }).then((result) => {
                    setMessage(result.ok ? "Reply sent. The collector will see it in their notes." : result.error);
                    if (result.ok) loadNotes();
                  });
                }}
              >
                <label className="text-sm">
                  Reply once
                  <textarea
                    className="field mt-1"
                    value={drafts[note.id] ?? ""}
                    onChange={(event) => setDrafts((current) => ({ ...current, [note.id]: event.target.value }))}
                  />
                </label>
                <button className="btn btn-ink justify-self-start" type="submit">Send reply</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
