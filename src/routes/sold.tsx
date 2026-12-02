import { createFileRoute } from "@tanstack/react-router";
import { CategoryWall } from "@/components/walls";
import { browseArt } from "@/lib/marketplace/api";

export const Route = createFileRoute("/sold")({
  loader: () => browseArt({ data: { status: "sold", sort: "newest", limit: 8 } }),
  component: Sold,
});

function Sold() {
  return (
    <CategoryWall
      title="Sold works"
      lede="These pieces already have a verified buyer. They cannot be purchased again."
      kind="sold"
    />
  );
}
