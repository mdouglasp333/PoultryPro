// Money received and change handed back are recorded for the receipt, while
// only their difference is income in the sale and cash-at-hand ledger.
export function validateSaleChange(
  tendered: unknown,
  change: unknown,
  netCash: number,
): { tendered: number; change: number } | null {
  if (tendered === undefined && change === undefined) return null;
  if (
    typeof tendered !== "number" || !Number.isSafeInteger(tendered) || tendered < 0 ||
    typeof change !== "number" || !Number.isSafeInteger(change) || change < 0 ||
    change > tendered || tendered - change !== Math.round(netCash)
  ) {
    throw new Error("Cash tendered minus change given must equal the cash retained for this payment.");
  }
  return { tendered, change };
}