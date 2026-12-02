import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArtGrid, Page } from "@/components/market";
import { getArtist } from "@/lib/marketplace/api";

export const Route = createFileRoute("/artist/$id")({
  loader: async ({ params }) => {
    const result = await getArtist({ data: params.id });
    if (!result.ok) throw notFound();
    return result.data;
  },
  component: ArtistPage,
});

function ArtistPage() {
  const artist = Route.useLoaderData();
  return (
    <Page>
      <p className="text-sm text-moss">@{artist.username}</p>
      <h1 className="font-display text-5xl">{artist.displayName}</h1>
      <p className="mt-2 text-muted">{artist.location}</p>
      {artist.isSample ? <span className="chip mt-3">Sample studio</span> : null}
      <p className="mt-4 max-w-2xl text-ink-soft">{artist.bio}</p>
      {artist.phone ? <p className="mt-3 text-sm">Phone: {artist.phone}</p> : <p className="mt-3 text-sm text-muted">Phone number is private.</p>}
      <div className="mt-10">
        <ArtGrid items={artist.works} />
      </div>
    </Page>
  );
}
