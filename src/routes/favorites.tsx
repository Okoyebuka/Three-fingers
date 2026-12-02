import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArtGrid, Page, RequireAccount } from "@/components/market";
import { listFavorites } from "@/lib/marketplace/api";
import type { ArtCard } from "@/lib/marketplace/types";

export const Route = createFileRoute("/favorites")({ component: FavoritesPage });

function FavoritesPage() {
  return <RequireAccount><FavoritesInner /></RequireAccount>;
}

function FavoritesInner() {
  const [items, setItems] = useState<ArtCard[] | null>(null);
  useEffect(() => {
    void listFavorites().then(setItems);
  }, []);
  return (
    <Page>
      <h1 className="font-display text-5xl">Saved works</h1>
      <div className="mt-8">
        {items === null ? <p className="text-muted">Loading…</p> : null}
        {items?.length === 0 ? <p className="text-muted">Nothing saved yet. Use Save on a work to keep it here.</p> : null}
        {items && items.length > 0 ? <ArtGrid items={items} /> : null}
      </div>
    </Page>
  );
}
