import { createFileRoute, Link } from "@tanstack/react-router";
import { ArtGrid, Page } from "@/components/market";
import { getHome } from "@/lib/marketplace/api";
import { formatNaira, settle } from "@/lib/marketplace/money";

export const Route = createFileRoute("/")({
  loader: () => getHome(),
  component: Home,
});

function Home() {
  const data = Route.useLoaderData();
  const example = settle(5_000_000, data.config.feeKobo);
  return (
    <div>
      <section className="mx-auto grid max-w-6xl items-end gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
        <div>
          <div className="mb-8 flex flex-wrap gap-3">
            <Link to="/explore" className="btn btn-clay">Explore artworks</Link>
            <Link to="/sell" className="btn btn-ink">Become seller</Link>
          </div>
          <h1 className="font-display text-5xl leading-none sm:text-7xl">Where to buy and sell art</h1>
        </div>
        <div className="grid grid-cols-5 gap-3">
          <img src="/art/lagoon.jpg" alt="Lagoon Night, dark water with amber light" className="col-span-3 aspect-[3/4] rounded-3xl object-cover" />
          <div className="col-span-2 flex flex-col gap-3">
            <img src="/art/vessels.jpg" alt="Three ceramic vessels" className="aspect-square rounded-3xl object-cover" />
            <img src="/art/adire.jpg" alt="Indigo textile study" className="aspect-[3/4] flex-1 rounded-3xl object-cover" />
          </div>
        </div>
      </section>

      <Page>
        <SectionTitle kicker="On the wall" title="Featured" href="/explore" />
        <ArtGrid items={data.featured.length ? data.featured : data.recent} />

        <SectionTitle kicker="Files, not objects" title="Digital art" href="/digital" />
        <ArtGrid items={data.digital} />

        <SectionTitle kicker="Made by hand" title="Handmade art" href="/handmade" />
        <ArtGrid items={data.handmade} />

        <SectionTitle kicker="Just arrived" title="Recently uploaded" href="/explore" />
        <ArtGrid items={data.recent} />

        <section className="mt-16">
          <h2 className="font-display text-4xl">Studios</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {data.artists.map((artist) => (
              <Link key={artist.userId} to="/artist/$id" params={{ id: artist.userId }} className="flex gap-4 rounded-3xl border border-line bg-card p-4">
                {artist.imageUrl ? (
                  <img src={artist.imageUrl} alt="" className="h-24 w-20 rounded-2xl object-cover" />
                ) : (
                  <div className="h-24 w-20 rounded-2xl bg-paper-2" />
                )}
                <div>
                  <p className="font-display text-2xl">{artist.displayName}</p>
                  <p className="text-sm text-muted">{artist.location} · {artist.works} works</p>
                  {artist.isSample ? <span className="chip mt-2">Sample studio</span> : null}
                  <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{artist.bio}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h2 className="font-display text-4xl">The count</h2>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Completed sales are verified payments only. Pending checkouts, failed payments, and cancelled orders are not included.
          </p>
          <dl className="mt-6 grid grid-cols-2 overflow-hidden rounded-3xl border border-line sm:grid-cols-4">
            <Stat label="Completed sales" value={String(data.stats.sales)} />
            <Stat label="Published works" value={String(data.stats.published)} />
            <Stat label="Approved studios" value={String(data.stats.sellers)} />
            <Stat label="Categories" value={String(data.stats.categories)} />
          </dl>
          <p className="mt-3 text-sm text-muted tabular-nums">Verified sales value {formatNaira(data.stats.volumeKobo)}.</p>
        </section>

        <section className="mt-16 grid gap-8 rounded-3xl bg-ink px-6 py-10 text-paper lg:grid-cols-2">
          <div>
            <h2 className="font-display text-4xl">The studio fee</h2>
            <p className="mt-4 text-paper-2">
              {formatNaira(data.config.feeKobo)} comes out of the artist’s proceeds after payment is verified. Buyers pay the listed price. Works priced at or below the fee cannot be listed.
            </p>
            <Link to="/legal/$slug" params={{ slug: "fees" }} className="btn btn-clay mt-6">Read the fee policy</Link>
          </div>
          {example.ok ? (
            <dl className="grid content-center gap-3 text-lg tabular-nums">
              <div className="flex justify-between border-b border-ink-soft pb-2"><dt>Listed price</dt><dd>{formatNaira(example.grossKobo)}</dd></div>
              <div className="flex justify-between border-b border-ink-soft pb-2"><dt>Studio fee</dt><dd>{formatNaira(example.feeKobo)}</dd></div>
              <div className="flex justify-between"><dt>Artist receives</dt><dd>{formatNaira(example.netKobo)}</dd></div>
            </dl>
          ) : null}
        </section>

        <section className="mt-16">
          <h2 className="font-display text-4xl">From the studio</h2>
          <p className="mt-2 text-sm text-muted">Notes about the sample works on the wall. These are not customer reviews.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <Quote title="Lagoon Night" body="A single digital file. The buyer receives it after the server marks the payment verified." />
            <Quote title="Three Vessels" body="A physical set from the sample Enugu studio. One sale, then it leaves the wall." />
            <Quote title="Sample studios" body="Ada, Ngozi, Kunle, and Tari are marked Sample. Their bank details are never public." />
          </div>
        </section>
      </Page>
    </div>
  );
}

function SectionTitle({ kicker, title, href }: { kicker: string; title: string; href: "/explore" | "/digital" | "/handmade" }) {
  return (
    <div className="mb-6 mt-16 flex items-end justify-between gap-4">
      <div>
        <p className="text-sm text-moss">{kicker}</p>
        <h2 className="font-display text-4xl">{title}</h2>
      </div>
      <Link to={href} className="text-sm font-medium text-clay">See all</Link>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card p-5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-2 font-display text-4xl tabular-nums">{value}</dd>
    </div>
  );
}

function Quote({ title, body }: { title: string; body: string }) {
  return (
    <blockquote className="rounded-3xl border border-line bg-card p-5">
      <p className="font-display text-2xl">{title}</p>
      <p className="mt-2 text-sm text-ink-soft">{body}</p>
    </blockquote>
  );
}
