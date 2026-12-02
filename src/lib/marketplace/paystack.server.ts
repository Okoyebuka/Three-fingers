import { readFileSync } from "node:fs";
import { join } from "node:path";

const PAYSTACK_API_BASE = "https://api.paystack.co";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REF_RE = /^[A-Za-z0-9._-]{3,120}$/;

function readEnvFileKey(name: string): string | null {
  try {
    const raw = readFileSync(join(process.cwd(), ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (key !== name) continue;
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      return value || null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Returns the Paystack test secret key from environment variables.
 * Rejects missing keys and explicitly blocks live keys (`sk_live_*`).
 */
export function getPaystackSecretKey(): string {
  const key = (process.env.PAYSTACK_SECRET_KEY?.trim() || readEnvFileKey("PAYSTACK_SECRET_KEY") || "").trim();
  if (!key) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  }
  if (key.startsWith("sk_live_") || !key.startsWith("sk_test_")) {
    throw new Error("Only Paystack test secret keys (sk_test_...) are permitted.");
  }
  return key;
}

export type PaystackInitializeInput = {
  amount_kobo: number;
  email: string;
  reference: string;
  callback_url?: string;
  metadata?: Record<string, unknown>;
};

export type PaystackInitializeResult = {
  authorization_url: string;
  access_code: string;
  reference: string;
};

export async function initializePaystackTransaction(
  input: PaystackInitializeInput,
): Promise<PaystackInitializeResult> {
  const amount = Number(input.amount_kobo);
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("amount_kobo must be a positive integer.");
  }
  const email = String(input.email ?? "").trim();
  if (!EMAIL_RE.test(email)) {
    throw new Error("A valid customer email is required.");
  }
  const reference = String(input.reference ?? "").trim();
  if (!REF_RE.test(reference)) {
    throw new Error("A valid transaction reference is required.");
  }

  const secretKey = getPaystackSecretKey();
  const payload: Record<string, unknown> = {
    amount,
    email,
    reference,
    currency: "NGN",
  };
  if (input.callback_url && /^https?:\/\//i.test(input.callback_url)) {
    payload.callback_url = input.callback_url;
  }
  if (input.metadata && typeof input.metadata === "object") {
    payload.metadata = input.metadata;
  }

  const response = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  const json = (await response.json().catch(() => null)) as {
    status?: boolean;
    message?: string;
    data?: {
      authorization_url?: string;
      access_code?: string;
      reference?: string;
    };
  } | null;

  if (!response.ok || !json?.status || !json.data?.authorization_url) {
    throw new Error(json?.message || "Paystack transaction initialization failed.");
  }

  return {
    authorization_url: json.data.authorization_url,
    access_code: json.data.access_code ?? "",
    reference: json.data.reference ?? reference,
  };
}

export type PaystackVerifyResult = {
  verified: boolean;
  status: string;
  reference: string;
  amount_kobo: number;
  currency: string;
  gateway_response: string;
  paid_at: string | null;
  metadata: Record<string, unknown> | null;
};

export async function verifyPaystackTransaction(referenceInput: string): Promise<PaystackVerifyResult> {
  const reference = String(referenceInput ?? "").trim();
  if (!REF_RE.test(reference)) {
    throw new Error("A valid transaction reference is required.");
  }

  const secretKey = getPaystackSecretKey();
  const response = await fetch(`${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      Accept: "application/json",
    },
  });

  const json = (await response.json().catch(() => null)) as {
    status?: boolean;
    message?: string;
    data?: {
      status?: string;
      reference?: string;
      amount?: number;
      currency?: string;
      gateway_response?: string;
      paid_at?: string | null;
      metadata?: unknown;
    };
  } | null;

  if (!response.ok || !json) {
    throw new Error(json?.message || "Paystack transaction verification failed.");
  }

  const data = json.data;
  const txStatus = String(data?.status ?? "failed");
  const verified = json.status === true && txStatus === "success";
  const metadata =
    data?.metadata && typeof data.metadata === "object" && !Array.isArray(data.metadata)
      ? (data.metadata as Record<string, unknown>)
      : null;

  return {
    verified,
    status: txStatus,
    reference: String(data?.reference ?? reference),
    amount_kobo: Number(data?.amount ?? 0),
    currency: String(data?.currency ?? "NGN"),
    gateway_response: String(data?.gateway_response ?? json.message ?? ""),
    paid_at: data?.paid_at ? String(data.paid_at) : null,
    metadata,
  };
}
