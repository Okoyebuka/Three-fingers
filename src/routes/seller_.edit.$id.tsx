import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SellerFrame } from "@/components/market";
import { listMyArtworks } from "@/lib/marketplace/api";
import { Upload, type ExistingArt } from "@/routes/seller_.upload";

export const Route = createFileRoute("/seller_/edit/$id")({ component: EditPage });

function EditPage() {
  const { id } = Route.useParams();
  return (
    <SellerFrame>
      <Editor id={id} />
    </SellerFrame>
  );
}

function Editor({ id }: { id: string }) {
  const [row, setRow] = useState<ExistingArt | null | undefined>(undefined);
  useEffect(() => {
    void listMyArtworks().then((rows) => {
      const match = rows.find((item) => item.id === id);
      setRow(match ?? null);
    });
  }, [id]);
  if (row === undefined) return <p className="text-muted">Opening the listing…</p>;
  if (!row) {
    return (
      <p>
        That work is not in your studio. <Link to="/seller/artworks" className="text-clay">Back to artworks</Link>
      </p>
    );
  }
  if (row.status === "sold" || row.status === "reserved") {
    return (
      <p>
        Sold and reserved works stay locked. <Link to="/seller/artworks" className="text-clay">Back to artworks</Link>
      </p>
    );
  }
  return <Upload existing={row} />;
}
