import { useLoaderData } from "@tanstack/react-router";
import { GalleryWall, Page } from "@/components/market";
import type { ArtCard } from "@/lib/marketplace/types";

export function CategoryWall({
  title,
  lede,
  kind,
}: {
  title: string;
  lede: string;
  kind: "digital" | "handmade" | "sold";
}) {
  const page = useLoaderData({ strict: false }) as { items: ArtCard[]; nextCursor: string | null };
  const query = {
    category: kind === "sold" ? "" as const : kind,
    status: kind === "sold" ? "sold" as const : "published" as const,
    sort: "newest" as const,
    limit: 8,
  };
  return (
    <Page>
      <p className="text-sm text-moss">{kind === "sold" ? "Already collected" : "Category"}</p>
      <h1 className="font-display text-5xl">{title}</h1>
      <p className="mt-3 max-w-xl text-ink-soft">{lede}</p>
      <div className="mt-8">
        <GalleryWall query={query} initialItems={page.items} initialCursor={page.nextCursor} />
      </div>
    </Page>
  );
}
