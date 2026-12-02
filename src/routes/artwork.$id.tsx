import { useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArtGrid, CurrencySelector, DisplayPrice, Page } from "@/components/market";
import { addToCart, createOrder, getArtwork, reportArtwork, sendInquiry, toggleFavorite } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/artwork/$id")({
  loader: async ({ params }) => {
    const result = await getArtwork({ data: params.id });
    if (!result.ok) throw notFound();
    return result.data;
  },
  component: ArtworkPage,
});

function idem(artworkId: string) {
  const key = `tf-idem-${artworkId}`;
  const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const next = crypto.randomUUID();
  sessionStorage.setItem(key, next);
  return next;
}

function ArtworkPage() {
  const art = Route.useLoaderData();
  const navigate = useNavigate();
  const { user, isPending } = useCurrentUserState();
  const [image, setImage] = useState(art.images[0] ?? art.imageUrl);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const next = `/artwork/${art.id}`;

  async function buy() {
    if (!user) {
      void navigate({ href: `/login?next=${encodeURIComponent(next)}` });
      return;
    }
    setBusy(true);
    setError("");
    const result = await createOrder({ data: { artworkId: art.id, idempotencyKey: idem(art.id) } });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    void navigate({ to: "/checkout/$orderId", params: { orderId: result.data.orderId } });
  }

  return (
    <Page>
      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <button type="button" className="block w-full" onClick={() => undefined} aria-label="Artwork image">
            <img src={image} alt={art.title} className="aspect-[4/5] w-full rounded-3xl object-cover" />
          </button>
          {art.images.length > 1 ? (
            <div className="mt-3 flex gap-2">
              {art.images.map((src) => (
                <button key={src} type="button" onClick={() => setImage(src)} className="h-16 w-14 overflow-hidden rounded-xl">
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div>
          <p className="text-sm uppercase tracking-wide text-moss">{art.category === "handmade" ? "Handmade" : "Digital"} · {art.location}</p>
          <h1 className="mt-2 font-display text-5xl">{art.title}</h1>
          <p className="mt-4 font-display text-3xl tabular-nums"><DisplayPrice priceKobo={art.priceKobo} /></p>
          <div className="mt-3"><CurrencySelector /></div>
          <p className="mt-2 text-xs text-muted">Display estimate only. Checkout and payments are in Nigerian naira (NGN).</p>
          <p className="mt-4 text-ink-soft">{art.description}</p>
          <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
            {art.medium ? <div><dt className="text-muted">Medium</dt><dd>{art.medium}</dd></div> : null}
            {art.dimensions ? <div><dt className="text-muted">Dimensions</dt><dd>{art.dimensions}</dd></div> : null}
            {art.year ? <div><dt className="text-muted">Year</dt><dd>{art.year}</dd></div> : null}
            {art.availability ? <div><dt className="text-muted">Availability</dt><dd>{art.availability}</dd></div> : null}
          </dl>
          <p className="mt-6 text-sm">
            Studio: <Link to="/artist/$id" params={{ id: art.sellerId }} className="text-clay">{art.sellerName}</Link>
            {art.isSample ? <span className="chip ml-2">Sample</span> : null}
          </p>
          {art.bio ? <p className="mt-2 text-sm text-muted">{art.bio}</p> : null}
          {art.phone ? <p className="mt-2 text-sm">Phone shared by the artist: {art.phone}</p> : <p className="mt-2 text-sm text-muted">This artist has not shared a phone number.</p>}
          {art.ratingCount > 0 ? <p className="mt-2 text-sm tabular-nums">{art.rating} from {art.ratingCount} reviews</p> : null}
          <p className="mt-4 text-sm capitalize text-muted">Status: {art.status.replace("_", " ")}</p>
          {error ? <p className="mt-3 text-sm text-clay-deep">{error}</p> : null}
          <div className="mt-6 flex flex-wrap gap-3">
            {art.status === "published" ? (
              <button type="button" className="btn btn-clay" disabled={busy || isPending} onClick={() => void buy()}>
                {busy ? "Starting checkout…" : "Buy this work"}
              </button>
            ) : (
              <p className="text-sm">This work cannot be purchased right now.</p>
            )}
            {user && art.status === "published" ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void addToCart({ data: art.id }).then((result) => toast(result.ok ? "Saved in your cart" : result.error))}
              >
                Add to cart
              </button>
            ) : null}
            {user ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void toggleFavorite({ data: art.id }).then((result) => toast(result.ok ? (result.data.saved ? "Saved" : "Removed") : result.error))}
              >
                Save
              </button>
            ) : null}
          </div>
          {user ? (
            <form
              className="mt-8 grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void sendInquiry({ data: { artworkId: art.id, message: note } }).then((result) => {
                  if (result.ok) {
                    setNote("");
                    toast(art.isSample ? "Note saved for the curator. This is a sample studio." : "Note sent to the artist.");
                  } else toast(result.error);
                });
              }}
            >
              <label className="text-sm font-medium">
                Message the studio
                <textarea className="field mt-2" value={note} onChange={(event) => setNote(event.target.value)} />
              </label>
              <button className="btn btn-ghost" type="submit">Send note</button>
            </form>
          ) : (
            <p className="mt-6 text-sm"><a href={`/login?next=${encodeURIComponent(next)}`} className="text-clay">Sign in</a> to buy or write to the artist.</p>
          )}
          {user ? (
            <form
              className="mt-6 grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void reportArtwork({ data: { artworkId: art.id, reason } }).then((result) => toast(result.ok ? "Report received" : result.error));
              }}
            >
              <label className="text-sm">
                Report this listing
                <input className="field mt-2" value={reason} onChange={(event) => setReason(event.target.value)} />
              </label>
              <button className="btn btn-ghost" type="submit">Send report</button>
            </form>
          ) : null}
        </div>
      </div>
      <h2 className="mb-6 mt-16 font-display text-3xl">Reviews</h2>
      {art.reviews.length === 0 ? (
        <p className="text-muted">No reviews yet. A review is written only after a verified purchase.</p>
      ) : (
        <ul className="grid gap-4">
          {art.reviews.map((review) => (
            <li key={review.id} className="rounded-3xl border border-line bg-card p-5">
              <p className="text-sm text-muted">{review.author} · {review.rating} of 5 · {review.createdAt}</p>
              {review.body ? <p className="mt-2">{review.body}</p> : null}
            </li>
          ))}
        </ul>
      )}
      <h2 className="mb-6 mt-16 font-display text-3xl">Related</h2>
      <ArtGrid items={art.related} />
    </Page>
  );
}
