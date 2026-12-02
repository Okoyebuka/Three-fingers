import { createFileRoute } from "@tanstack/react-router";
import { initializePaystackTransaction } from "@/lib/marketplace/paystack.server";

export const Route = createFileRoute("/api/paystack/initialize")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: {
          amount_kobo?: unknown;
          email?: unknown;
          reference?: unknown;
          callback_url?: unknown;
          orderId?: unknown;
        };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ ok: false, error: "Invalid JSON request body." }, { status: 400 });
        }

        const amount_kobo = Number(body.amount_kobo);
        const email = typeof body.email === "string" ? body.email.trim() : "";
        const reference = typeof body.reference === "string" ? body.reference.trim() : "";
        const callback_url = typeof body.callback_url === "string" ? body.callback_url.trim() : undefined;
        const orderId = typeof body.orderId === "string" ? body.orderId.trim() : undefined;

        if (!Number.isInteger(amount_kobo) || amount_kobo <= 0) {
          return Response.json({ ok: false, error: "amount_kobo must be a positive integer." }, { status: 400 });
        }
        if (!email) {
          return Response.json({ ok: false, error: "email is required." }, { status: 400 });
        }
        if (!reference) {
          return Response.json({ ok: false, error: "reference is required." }, { status: 400 });
        }

        try {
          const result = await initializePaystackTransaction({
            amount_kobo,
            email,
            reference,
            callback_url,
            metadata: orderId ? { orderId } : undefined,
          });
          return Response.json(
            {
              ok: true,
              authorization_url: result.authorization_url,
              access_code: result.access_code,
              reference: result.reference,
            },
            { status: 200 },
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not initialize Paystack payment.";
          const status = /not configured|not allowed|permitted/i.test(message) ? 500 : 502;
          return Response.json({ ok: false, error: message }, { status });
        }
      },
    },
  },
});
