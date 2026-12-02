/** Integer kobo only. 100 kobo = ₦1. Never use floating point for balances. */

export const DEFAULT_FEE_KOBO = 0;

export type Settlement =
  | { ok: true; grossKobo: number; feeKobo: number; processingKobo: number; netKobo: number }
  | { ok: false; reason: "low_value"; grossKobo: number; feeKobo: number };

export function nairaToKobo(naira: number): number {
  if (!Number.isFinite(naira) || naira <= 0) {
    throw new Error("Enter a price above zero");
  }
  const kobo = Math.round(naira * 100);
  if (!Number.isSafeInteger(kobo)) throw new Error("That price is too large");
  return kobo;
}

export function formatNaira(kobo: number): string {
  const sign = kobo < 0 ? "-" : "";
  const abs = Math.abs(kobo);
  const naira = abs / 100;
  const body = naira.toLocaleString("en-NG", {
    minimumFractionDigits: abs % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${sign}₦${body}`;
}

export function settle(grossKobo: number, feeKobo: number, processingKobo = 0): Settlement {
  if (
    !Number.isInteger(grossKobo) ||
    !Number.isInteger(feeKobo) ||
    !Number.isInteger(processingKobo)
  ) {
    throw new Error("Money must be whole kobo");
  }
  if (grossKobo < 0 || feeKobo < 0 || processingKobo < 0) {
    throw new Error("Money cannot be negative");
  }
  if (grossKobo <= feeKobo + processingKobo) {
    return { ok: false, reason: "low_value", grossKobo, feeKobo };
  }
  return {
    ok: true,
    grossKobo,
    feeKobo,
    processingKobo,
    netKobo: grossKobo - feeKobo - processingKobo,
  };
}

export function purchaseBlock(input: {
  priceKobo: number;
  feeKobo?: number;
  agreementFeeKobo?: number | null;
  sellerStatus: string;
  buyerIsSeller: boolean;
  status: string;
}): string | null {
  if (input.buyerIsSeller) return "You cannot buy your own artwork.";
  if (input.status !== "published") return "This artwork is not available.";
  if (input.sellerStatus !== "approved") return "This studio cannot sell right now.";
  if (!Number.isInteger(input.priceKobo) || input.priceKobo <= 0) {
    return "This work has an invalid price.";
  }
  return null;
}

export const AGREEMENT_VERSION_FALLBACK = "2026.3";

export function agreementText(_feeKobo = 0): string {
  return "I confirm that I have the right to sell the works I list on Three Fingers. Artists receive 100% of verified buyer sales with no post-sale studio fee or commission deducted. I understand my bank details are used only for payouts and are never shown on public artwork pages. Phone numbers are shown only if I turn sharing on.";
}
