export function formatEnumLabel(value?: string | null): string {
  if (!value) return "—";
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW"]);
const THREE_DECIMAL_CURRENCIES = new Set(["KWD", "BHD", "OMR"]);

export function getCurrencyPrecision(currency = "USD"): number {
  const upper = (currency || "USD").trim().toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(upper)) return 0;
  if (THREE_DECIMAL_CURRENCIES.has(upper)) return 3;
  return 2;
}

export function formatCurrencyAmount(
  amount?: number | null,
  currency = "USD",
): string {
  if (amount === null || amount === undefined) return "Restricted";
  const upper = (currency || "USD").trim().toUpperCase();
  const locale = upper === "INR" ? "en-IN" : "en-US";
  const precision = getCurrencyPrecision(upper);
  const threshold = precision === 0 ? 0.5 : Math.pow(10, -precision) / 2;
  const hasDecimals =
    precision > 0 && Math.abs(amount - Math.trunc(amount)) > threshold;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: upper,
      minimumFractionDigits: hasDecimals ? precision : 0,
      maximumFractionDigits: precision,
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
      maximumFractionDigits: 3,
    }).format(amount);
    return `${formatted} (Mixed Currencies)`;
  }
  return formatCurrencyAmount(amount, upper);
}
