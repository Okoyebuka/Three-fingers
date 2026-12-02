import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Page, RequireAccount } from "@/components/market";
import { addReview, getOrder } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";
import type { OrderReceipt } from "@/lib/marketplace/types";

export const Route = createFileRoute("/orders_/$id")({ component: ReceiptPage });

function ReceiptPage() {
  const { id } = Route.useParams();
  return <RequireAccount><Receipt id={id} /></RequireAccount>;
}

function downloadName(title: string, url: string) {
  const ext = url.startsWith("data:image/png") ? "png" : url.startsWith("data:image/webp") ? "webp" : "jpg";
  const safe = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "artwork";
  return `${safe}.${ext}`;
}

function Receipt({ id }: { id: string }) {
  const [order, setOrder] = useState<OrderReceipt | null>(null);
  const [error, setError] = useState("");
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    void getOrder({ data: id }).then((result) => {
      if (result.ok) setOrder(result.data);
      else setError(result.error);
    });
  }, [id]);
  if (error) return <Page><p>{error}</p></Page>;
  if (!order) return <Page><p className="text-muted">Loading receipt…</p></Page>;
  return (
    <Page>
      <div className="mx-auto max-w-xl">
        <p className="text-sm text-moss">Receipt</p>
        <h1 className="font-display text-4xl">{order.title}</h1>
        <p className="mt-2 text-sm text-muted">Reference {order.id.slice(0, 8).toUpperCase()}</p>
        <dl className="mt-6 grid gap-2 tabular-nums">
          <div className="flex justify-between"><dt>Status</dt><dd className="capitalize">{order.status.replaceAll("_", " ")}</dd></div>
          <div className="flex justify-between"><dt>Paid</dt><dd>{formatNaira(order.grossKobo)}</dd></div>
          <div className="flex justify-between"><dt>Studio fee</dt><dd>{formatNaira(order.feeKobo)}</dd></div>
          <div className="flex justify-between"><dt>Artist net</dt><dd>{formatNaira(order.netKobo)}</dd></div>
          <div className="flex justify-between"><dt>Artist</dt><dd>{order.sellerName}</dd></div>
        </dl>
        {order.fileUrl ? (
          <a className="btn btn-clay mt-6" href={order.fileUrl} download={downloadName(order.title, order.fileUrl)}>
            Download file
          </a>
        ) : null}
        {order.status === "paid" && order.category === "handmade" ? (
          <p className="mt-6 text-sm text-muted">This is a physical work. There is no file. Arrange collection or delivery with the studio.</p>
        ) : null}
        {order.status === "paid" && order.category === "digital" && !order.fileUrl ? (
          <p className="mt-6 text-sm text-muted">The file is available to the buyer on this receipt after payment is verified.</p>
        ) : null}
        {order.status === "paid" ? (
          <form
            className="mt-8 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void addReview({ data: { orderId: order.id, rating, body } }).then((result) => {
                setNote(result.ok ? "Review saved." : result.error);
              });
            }}
          >
            <fieldset className="grid gap-2">
              <legend className="text-sm">Rating</legend>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((score) => (
                  <button
                    key={score}
                    type="button"
                    className={rating === score ? "btn btn-ink" : "btn btn-ghost"}
                    aria-pressed={rating === score}
                    onClick={() => setRating(score)}
                  >
                    {score} of 5
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="text-sm">
              Note
              <textarea className="field mt-1" value={body} onChange={(event) => setBody(event.target.value)} />
            </label>
            <button className="btn btn-ink" type="submit">Save review</button>
            {note ? <p className="text-sm">{note}</p> : null}
          </form>
        ) : null}
        <Link to="/orders" className="mt-6 inline-block text-clay">All orders</Link>
      </div>
    </Page>
  );
}
