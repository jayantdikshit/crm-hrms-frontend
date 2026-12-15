export function formatEnumLabel(value?: string | null): string {
  if (!value) return "—";
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatCurrencyAmount(
  amount?: number | null,
  currency = "USD",
): string {
  if (amount === null || amount === undefined) return "Restricted";
  const upper = (currency || "USD").toUpperCase();
  const locale = upper === "INR" ? "en-IN" : "en-US";
  const hasDecimals = Math.abs(amount - Math.trunc(amount)) > 0.0001;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: upper,
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    }).format(amount);
  } catch {
    return `${upper} ${amount.toLocaleString()}`;
  }
}

export function formatMultiCurrencyTotal(
  amount?: number | null,
  currency?: string | null,
): string {
  if (amount === null || amount === undefined) return "Restricted";
  const upper = (currency || "").trim().toUpperCase();
  if (!upper || upper === "ALL" || upper === "MIXED") {
    const hasDecimals = Math.abs(amount - Math.trunc(amount)) > 0.0001;
    const formatted = new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 0,
    }).format(amount);
    return `${formatted} (Mixed Currencies)`;
  }
  return formatCurrencyAmount(amount, upper);
}
