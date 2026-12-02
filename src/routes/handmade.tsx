import { createFileRoute } from "@tanstack/react-router";
import { CategoryWall } from "@/components/walls";
import { browseArt } from "@/lib/marketplace/api";

export const Route = createFileRoute("/handmade")({
  loader: () => browseArt({ data: { category: "handmade", status: "published", sort: "newest", limit: 8 } }),
  component: Handmade,
});

function Handmade() {
  return (
    <CategoryWall
      title="Handmade art"
      lede="Objects made once. A verified sale takes the piece off the wall."
      kind="handmade"
    />
  );
}
