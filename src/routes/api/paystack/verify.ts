import { createFileRoute } from "@tanstack/react-router";
import { verifyPaystackTransaction } from "@/lib/marketplace/paystack.server";

async function handleVerify(reference: string) {
  const trimmed = reference.trim();
  if (!trimmed) {
    return Response.json({ ok: false, verified: false, error: "reference is required." }, { status: 400 });
  }
  try {
    const result = await verifyPaystackTransaction(trimmed);
    return Response.json(
      {
        ok: true,
        ...result,
      },
      { status: 200 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not verify Paystack payment.";
    const status = /not configured|not allowed|permitted/i.test(message) ? 500 : 502;
    return Response.json({ ok: false, verified: false, error: message }, { status });
  }
}

export const Route = createFileRoute("/api/paystack/verify")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const reference = url.searchParams.get("reference") ?? url.searchParams.get("trxref") ?? "";
        return handleVerify(reference);
      },
      POST: async ({ request }) => {
        let body: { reference?: unknown };
        try {
          body = (await request.json()) as { reference?: unknown };
        } catch {
          return Response.json({ ok: false, verified: false, error: "Invalid JSON request body." }, { status: 400 });
        }
        const reference = typeof body.reference === "string" ? body.reference : "";
        return handleVerify(reference);
      },
    },
  },
});
