import { useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Field, SellerFrame } from "@/components/market";
import { useStudio } from "@/components/shell";
import { saveArtwork, type ArtworkInput } from "@/lib/marketplace/api";
import { fileToJpeg } from "@/lib/marketplace/images";
import { formatNaira, settle } from "@/lib/marketplace/money";

export const Route = createFileRoute("/seller_/upload")({ component: UploadPage });

export type ExistingArt = {
  id: string;
  title: string;
  priceKobo: number;
  status: string;
  imageUrl: string;
  location: string;
  category: string;
  description: string;
  dimensions: string;
  medium: string;
  year: number | null;
  availability: string;
};

function UploadPage() {
  return (
    <SellerFrame>
      <Upload />
    </SellerFrame>
  );
}

export function Upload({ existing }: { existing?: ExistingArt }) {
  const { config } = useStudio();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(existing?.imageUrl ?? "");
  const [price, setPrice] = useState(existing ? String(Math.round(existing.priceKobo / 100)) : "25000");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rights, setRights] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const naira = Number(price);
  const math = Number.isFinite(naira) && naira > 0 ? settle(Math.round(naira * 100), config.feeKobo) : null;

  async function submit(publish: boolean, formEl: HTMLFormElement) {
    setError("");
    const form = new FormData(formEl);
    const file = form.get("image");
    const hasFile = file instanceof File && file.size > 0;
    if (!hasFile && !existing) {
      setError("Add a primary image.");
      return;
    }
    setBusy(true);
    try {
      const imageData = hasFile ? await fileToJpeg(file) : "";
      const extraFiles = form
        .getAll("extras")
        .filter((item): item is File => item instanceof File && item.size > 0)
        .slice(0, 3);
      const extraImages: string[] = [];
      for (const extra of extraFiles) extraImages.push(await fileToJpeg(extra));
      const input: ArtworkInput = {
        id: existing?.id ?? null,
        title: String(form.get("title") ?? ""),
        description: String(form.get("description") ?? ""),
        category: form.get("category") === "handmade" ? "handmade" : "digital",
        priceNaira: naira,
        location: String(form.get("location") ?? ""),
        imageData,
        extraImages,
        dimensions: String(form.get("dimensions") ?? ""),
        medium: String(form.get("medium") ?? ""),
        year: form.get("year") ? Number(form.get("year")) : null,
        availability: String(form.get("availability") ?? ""),
        publish,
        rightsConfirmed: rights,
      };
      const result = await saveArtwork({ data: input });
      if (!result.ok) {
        setError(result.error);
        setBusy(false);
        return;
      }
      void navigate({ to: "/seller/artworks" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
      setBusy(false);
    }
  }

  return (
    <form
      ref={formRef}
      className="grid max-w-2xl gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(true, event.currentTarget);
      }}
    >
      <h1 className="font-display text-5xl">{existing ? "Edit artwork" : "Upload artwork"}</h1>
      {existing ? (
        <p className="text-sm text-muted capitalize">
          Current status: {existing.status.replaceAll("_", " ")}. Publishing again requires the rights box, which starts unchecked. Leave the image empty to keep the current one.
        </p>
      ) : null}
      <Field label="Title">
        <input className="field" name="title" defaultValue={existing?.title} required />
      </Field>
      <Field label="Description">
        <textarea className="field min-h-32" name="description" defaultValue={existing?.description} required />
      </Field>
      <Field label="Category">
        <select className="field" name="category" defaultValue={existing?.category === "handmade" ? "handmade" : "digital"}>
          <option value="digital">Digital art</option>
          <option value="handmade">Handmade art</option>
        </select>
      </Field>
      <Field label="Price in naira" hint={math?.ok ? `You would receive ${formatNaira(math.netKobo)} after the studio fee.` : "Must be above the studio fee to publish."}>
        <input
          className="field"
          name="price"
          inputMode="numeric"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          required
        />
      </Field>
      <Field label="Location">
        <input className="field" name="location" defaultValue={existing?.location} required />
      </Field>
      <Field label="Primary image">
        <input
          className="field"
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required={!existing}
          onChange={(event) => {
            const next = event.target.files?.[0];
            if (!next) return;
            void fileToJpeg(next)
              .then(setPreview)
              .catch((err: unknown) => setError(err instanceof Error ? err.message : "Image error"));
          }}
        />
      </Field>
      <Field label="More images" hint="Up to three. Added only when you replace the primary image.">
        <input className="field" name="extras" type="file" accept="image/jpeg,image/png,image/webp" multiple />
      </Field>
      {preview ? <img src={preview} alt="Listing preview" className="aspect-[4/5] max-w-xs rounded-3xl object-cover" /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Dimensions">
          <input className="field" name="dimensions" defaultValue={existing?.dimensions} />
        </Field>
        <Field label="Medium">
          <input className="field" name="medium" defaultValue={existing?.medium} />
        </Field>
        <Field label="Year">
          <input className="field" name="year" inputMode="numeric" defaultValue={existing?.year ?? ""} />
        </Field>
        <Field label="Availability">
          <input className="field" name="availability" placeholder="Unique work" defaultValue={existing?.availability} />
        </Field>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={rights} onChange={(event) => setRights(event.target.checked)} />
        <span>I have the right to sell this work. Required to publish. Starts unchecked.</span>
      </label>
      {error ? <p className="text-sm text-clay-deep">{error}</p> : null}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-clay" type="submit" disabled={busy}>
          {existing ? "Save and publish" : "Publish"}
        </button>
        <button
          className="btn btn-ghost"
          type="button"
          disabled={busy}
          onClick={() => {
            if (formRef.current) void submit(false, formRef.current);
          }}
        >
          Save draft
        </button>
      </div>
    </form>
  );
}
