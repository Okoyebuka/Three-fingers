import { createFileRoute } from "@tanstack/react-router";
import { CategoryWall } from "@/components/walls";
import { browseArt } from "@/lib/marketplace/api";

export const Route = createFileRoute("/digital")({
  loader: () => browseArt({ data: { category: "digital", status: "published", sort: "newest", limit: 8 } }),
  component: Digital,
});

function Digital() {
  return (
    <CategoryWall
      title="Digital art"
      lede="Single-edition files. The buyer receives the work after payment is verified on the server."
      kind="digital"
    />
  );
}
