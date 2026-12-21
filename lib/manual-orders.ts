export type BankDetails = { beneficiary: string; iban: string };

// Bank details belong to a deployment's settings, not to this repository. Call this on
// the server and pass the result down. Orders stay closed until both values are set.
export function bankDetails(): BankDetails | null {
  const beneficiary = process.env.MANUAL_PAYMENT_BENEFICIARY?.trim() || "";
  const iban = process.env.MANUAL_PAYMENT_IBAN?.trim() || "";
  return beneficiary && iban ? { beneficiary, iban } : null;
}

export const BETA_MANUAL_PAYMENT = {
  currency: "EUR",
  descriptionFormat: "<KarixMC username or account email> <package code>",
  descriptionExample: "Karixai GOLD"
} as const;

const pointOrderCodeByDatabaseCode = new Map<string, string>([
  ["POINTS_5M", "SMALL"],
  ["POINTS_10M", "MEDIUM"],
  ["POINTS_25M", "BIG"],
  ["POINTS_50M", "MAX"]
]);

const pointOrderCodeByAmount = new Map<number, string>([
  [5_000_000, "SMALL"],
  [10_000_000, "MEDIUM"],
  [25_000_000, "BIG"],
  [50_000_000, "MAX"]
]);

export function pointPackageOrderCode(databaseCode: string, amountPoints?: number) {
  if (amountPoints !== undefined) {
    const amountCode = pointOrderCodeByAmount.get(amountPoints);
    if (amountCode) return amountCode;
  }
  return pointOrderCodeByDatabaseCode.get(databaseCode) || databaseCode;
}
