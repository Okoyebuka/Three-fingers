import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CurrencySelector, GalleryWall, Page } from "@/components/market";
import { browseArt, listLocations } from "@/lib/marketplace/api";
import type { BrowseInput, BrowseSort } from "@/lib/marketplace/browse";

export const Route = createFileRoute("/explore")({
  loader: async () => {
    const query: BrowseInput = { status: "published", sort: "newest", limit: 8 };
    const [page, locations] = await Promise.all([browseArt({ data: query }), listLocations()]);
    return { page, locations };
  },
  component: Explore,
});

function Explore() {
  const data = Route.useLoaderData();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<"" | "digital" | "handmade">("");
  const [location, setLocation] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [sort, setSort] = useState<BrowseSort>("newest");

  const minN = Number(min);
  const maxN = Number(max);
  const query: BrowseInput = {
    q,
    category,
    location,
    minKobo: Number.isFinite(minN) && minN > 0 ? Math.round(minN * 100) : null,
    maxKobo: Number.isFinite(maxN) && maxN > 0 ? Math.round(maxN * 100) : null,
    sort,
    status: "published",
    limit: 8,
  };
  const initial = !q && !category && !location && !min && !max && sort === "newest";

  return (
    <Page>
      <p className="text-sm text-moss">The wall</p>
      <div className="flex flex-wrap items-end justify-between gap-4"><h1 className="font-display text-5xl">Explore artworks</h1><CurrencySelector /></div>
      <p className="mt-2 text-xs text-muted">Other currencies are approximate displays only. Artwork prices and checkout remain in NGN.</p>
      <form className="mt-6 grid gap-3 md:grid-cols-6" onSubmit={(event) => event.preventDefault()}>
        <label className="md:col-span-2">
          <span className="sr-only">Search</span>
          <input className="field" value={q} placeholder="Title, description, or artist" onChange={(event) => setQ(event.target.value)} />
        </label>
        <select className="field" aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value as "" | "digital" | "handmade")}>
          <option value="">All categories</option>
          <option value="digital">Digital</option>
          <option value="handmade">Handmade</option>
        </select>
        <select className="field" aria-label="Location" value={location} onChange={(event) => setLocation(event.target.value)}>
          <option value="">All locations</option>
          {data.locations.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <select className="field" aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value as BrowseSort)}>
          <option value="newest">Newest</option>
          <option value="price_asc">Price, low to high</option>
          <option value="price_desc">Price, high to low</option>
          <option value="popular">Most saved</option>
        </select>
        <input className="field" inputMode="numeric" placeholder="Min ₦" aria-label="Minimum price in naira" value={min} onChange={(event) => setMin(event.target.value)} />
        <input className="field" inputMode="numeric" placeholder="Max ₦" aria-label="Maximum price in naira" value={max} onChange={(event) => setMax(event.target.value)} />
      </form>
      <div className="mt-8">
        <GalleryWall
          query={query}
          initialItems={initial ? data.page.items : undefined}
          initialCursor={initial ? data.page.nextCursor : undefined}
        />
      </div>
    </Page>
  );
}
