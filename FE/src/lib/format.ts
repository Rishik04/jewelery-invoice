// Indian-style compact money, always 2 decimals: ₹3.90Cr, ₹40.43L, ₹92.80K, ₹436
export const formatINR = (amount: number): string => {
  const n = Number(amount) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_00_00_000) return `${sign}₹${(abs / 1_00_00_000).toFixed(2)}Cr`;
  if (abs >= 1_00_000) return `${sign}₹${(abs / 1_00_000).toFixed(2)}L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(2)}K`;
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
};

// Short label for chart axes (no ₹, 0 to 1 decimals): 1.2L, 45K, 0
export const formatAxisINR = (amount: number): string => {
  const n = Number(amount) || 0;
  const abs = Math.abs(n);
  const trim = (x: number) => String(Number(x.toFixed(1)));
  if (abs >= 1_00_00_000) return `${trim(n / 1_00_00_000)}Cr`;
  if (abs >= 1_00_000) return `${trim(n / 1_00_000)}L`;
  if (abs >= 1_000) return `${trim(n / 1_000)}K`;
  return String(Math.round(n));
};
