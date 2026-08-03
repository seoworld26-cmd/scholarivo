export function displayCountry(value: unknown, locale?: string): string {
  const country = String(value || "").trim();
  if (!/^[A-Za-z]{2}$/.test(country)) return country;
  try {
    return new Intl.DisplayNames([locale || (typeof navigator !== "undefined" ? navigator.language : "en")], { type: "region" }).of(country.toUpperCase()) || country;
  } catch {
    return country;
  }
}
