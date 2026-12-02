import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { browseArt } from "@/lib/marketplace/api";
import type { BrowseInput } from "@/lib/marketplace/browse";
import { formatNaira } from "@/lib/marketplace/money";
import type { ArtCard } from "@/lib/marketplace/types";
import { DISPLAY_CURRENCIES, useStudio } from "@/components/shell";

export function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">{children}</div>;
}

export function categoryLabel(category: string) {
  return category === "handmade" ? "Handmade" : "Digital";
}

export function formatDisplayPrice(priceKobo: number, currency: string, rates: Partial<Record<string, number>>): string {
  const rate = rates[currency];
  if (currency !== "NGN" && (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0)) {
    return formatNaira(priceKobo);
  }
  const amount = (priceKobo / 100) * (rate ?? 1);
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function CurrencySelector() {
  const { displayCurrency, setDisplayCurrency } = useStudio();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Display currency</span>
      <select
        className="field min-w-40"
        aria-label="Display currency"
        value={displayCurrency}
        onChange={(event) => setDisplayCurrency(event.target.value as "NGN" | "USD" | "GBP" | "EUR" | "CAD")}
      >
        {DISPLAY_CURRENCIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </label>
  );
}

export function DisplayPrice({ priceKobo }: { priceKobo: number }) {
  const { displayCurrency, exchangeRates } = useStudio();
  return <>{formatDisplayPrice(priceKobo, displayCurrency, exchangeRates)}</>;
}

export function ArtCardView({ art }: { art: ArtCard }) {
  return (
    <Link to="/artwork/$id" params={{ id: art.id }} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden bg-paper-2">
        <img
          src={art.imageUrl}
          alt={`${art.title}, ${categoryLabel(art.category)} artwork`}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        {art.isSample ? <span className="chip absolute left-3 top-3">Sample</span> : null}
        {art.status === "sold" ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-ink px-3 py-1 text-xs font-medium text-paper">Sold</span>
        ) : null}
        {art.status === "reserved" ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-clay px-3 py-1 text-xs font-medium text-paper">Held</span>
        ) : null}
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl leading-tight">{art.title}</h3>
          <p className="mt-1 text-sm text-muted">{art.sellerName} · {art.location}</p>
        </div>
        <p className="tabular-nums text-sm font-medium"><DisplayPrice priceKobo={art.priceKobo} /></p>
      </div>
      <p className="mt-1 text-xs font-medium uppercase tracking-wide text-moss">{categoryLabel(art.category)}</p>
    </Link>
  );
}

export function ArtGrid({ items }: { items: ArtCard[] }) {
  if (!items.length) return <p className="text-muted">Nothing is on this wall yet.</p>;
  return (
    <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((art) => (
        <ArtCardView key={art.id} art={art} />
      ))}
    </div>
  );
}

export function GalleryWall({
  query,
  initialItems,
  initialCursor,
}: {
  query: BrowseInput;
  initialItems?: ArtCard[];
  initialCursor?: string | null;
}) {
  const queryKey = JSON.stringify(query);
  const [pack, setPack] = useState({
    queryKey,
    items: initialItems ?? [],
    cursor: initialCursor ?? null,
    loading: false,
    error: "",
  });
  const sentinel = useRef<HTMLDivElement>(null);
  const queryRef = useRef(query);
  queryRef.current = query;

  useEffect(() => {
    if (pack.queryKey === queryKey) return;
    let cancel = false;
    setPack((current) => ({ ...current, loading: true, error: "" }));
    browseArt({ data: queryRef.current })
      .then((result) => {
        if (cancel) return;
        setPack({
          queryKey,
          items: result.items,
          cursor: result.nextCursor,
          loading: false,
          error: "",
        });
      })
      .catch(() => {
        if (!cancel) setPack((current) => ({ ...current, loading: false, error: "The wall did not load." }));
      });
    return () => {
      cancel = true;
    };
  }, [queryKey, pack.queryKey]);

  async function loadMore() {
    if (!pack.cursor || pack.loading) return;
    setPack((current) => ({ ...current, loading: true, error: "" }));
    try {
      const result = await browseArt({ data: { ...queryRef.current, cursor: pack.cursor } });
      setPack((current) => {
        const seen = new Set(current.items.map((item) => item.id));
        const extra = result.items.filter((item) => !seen.has(item.id));
        return {
          ...current,
          items: [...current.items, ...extra],
          cursor: result.nextCursor,
          loading: false,
          error: "",
        };
      });
    } catch {
      setPack((current) => ({ ...current, loading: false, error: "Could not load more." }));
    }
  }

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !pack.cursor) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: "480px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [pack.cursor, pack.loading, pack.items.length]);

  return (
    <div>
      {pack.loading && pack.items.length === 0 ? (
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="aspect-[4/5] animate-pulse bg-paper-2" />
          ))}
        </div>
      ) : null}
      {pack.items.length === 0 && !pack.loading ? (
        <p className="rounded-3xl border border-dashed border-line bg-card px-6 py-16 text-center text-muted">
          Nothing matches. Clear a filter or try another word.
        </p>
      ) : (
        <ArtGrid items={pack.items} />
      )}
      {pack.error ? (
        <p className="mt-6 text-clay-deep">
          {pack.error}{" "}
          <button type="button" className="underline" onClick={() => void loadMore()}>
            Retry
          </button>
        </p>
      ) : null}
      <div ref={sentinel} className="h-8" />
      {pack.cursor ? (
        <div className="mt-2 flex justify-center">
          <button type="button" className="btn btn-ghost" onClick={() => void loadMore()} disabled={pack.loading}>
            {pack.loading ? "Loading…" : "Load more"}
          </button>
        </div>
      ) : pack.items.length > 0 ? (
        <p className="mt-6 text-center text-sm text-muted">You have reached the end of the wall.</p>
      ) : null}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-moss-soft px-4 py-3 text-sm text-moss">{children}</p>;
}

export function SellerFrame({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  const studio = useStudio();
  if (isPending || !studio.ready) return <Page><p className="text-muted">Opening your studio…</p></Page>;
  if (!user) return <RedirectToSignIn />;
  if (!studio.profile) return <Navigate to="/onboarding" />;
  if (studio.profile.role !== "seller") {
    return (
      <Page>
        <h1 className="font-display text-4xl">This desk is for sellers</h1>
        <p className="mt-3 text-muted">Buyers can browse and collect. Open a studio when you want to list work.</p>
        <Link to="/sell" className="btn btn-clay mt-6">Become a seller</Link>
      </Page>
    );
  }
  const links = [
    ["/seller", "Overview"],
    ["/seller/upload", "Upload"],
    ["/seller/artworks", "Artworks"],
    ["/seller/sales", "Sales"],
    ["/seller/earnings", "Earnings"],
    ["/seller/settings", "Profile"],
  ] as const;
  return (
    <Page>
      <nav className="mb-8 flex gap-2 overflow-x-auto pb-1" aria-label="Seller">
        {links.map(([to, label]) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: true }}
            activeProps={{ className: "btn btn-ink shrink-0" }}
            inactiveProps={{ className: "btn btn-ghost shrink-0" }}
          >
            {label}
          </Link>
        ))}
      </nav>
      {studio.profile.needsAgreement ? (
        <Notice>
          The studio fee changed. Accept the current agreement on your profile before new work can sell.
        </Notice>
      ) : null}
      {studio.profile.sellerStatus !== "approved" ? (
        <p className="mt-3 text-sm text-clay-deep">Studio status: {studio.profile.sellerStatus}.</p>
      ) : null}
      <div className="mt-6">{children}</div>
    </Page>
  );
}

export function RequireAccount({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  const studio = useStudio();
  if (isPending || !studio.ready) return <Page><p className="text-muted">Loading your account…</p></Page>;
  if (!user) return <RedirectToSignIn />;
  if (!studio.profile) return <Navigate to="/onboarding" />;
  return <>{children}</>;
}
