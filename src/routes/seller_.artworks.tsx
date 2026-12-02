import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SellerFrame } from "@/components/market";
import { listMyArtworks, setMyArtworkStatus } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";

export const Route = createFileRoute("/seller_/artworks")({ component: ArtworksPage });

function ArtworksPage() {
  return <SellerFrame><Mine /></SellerFrame>;
}

function Mine() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listMyArtworks>> | null>(null);
  function load() {
    void listMyArtworks().then(setRows);
  }
  useEffect(load, []);
  return (
    <div>
      <div className="flex items-end justify-between">
        <h1 className="font-display text-5xl">My artworks</h1>
        <Link to="/seller/upload" className="btn btn-clay">Upload</Link>
      </div>
      <ul className="mt-8 grid gap-4">
        {rows?.length === 0 ? <li className="text-muted">Nothing uploaded yet.</li> : null}
        {rows?.map((art) => (
          <li key={art.id} className="flex flex-wrap items-center gap-4 rounded-3xl border border-line bg-card p-3">
            <img src={art.imageUrl} alt="" className="h-24 w-20 rounded-2xl object-cover" />
            <div className="min-w-40 flex-1">
              <p className="font-display text-2xl">{art.title}</p>
              <p className="text-sm text-muted capitalize">{art.status.replaceAll("_", " ")} · {formatNaira(art.priceKobo)} · {art.location}</p>
            </div>
            {art.status !== "sold" && art.status !== "reserved" ? (
              <Link to="/seller/edit/$id" params={{ id: art.id }} className="btn btn-ghost">Edit</Link>
            ) : null}
            {art.status === "published" ? (
              <button type="button" className="btn btn-ghost" onClick={() => void setMyArtworkStatus({ data: { id: art.id, status: "draft" } }).then(load)}>
                Unpublish
              </button>
            ) : null}
            {art.status !== "sold" && art.status !== "reserved" ? (
              <button type="button" className="btn btn-ghost" onClick={() => void setMyArtworkStatus({ data: { id: art.id, status: "rejected" } }).then(load)}>
                Remove
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
