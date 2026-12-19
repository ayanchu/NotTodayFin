// Offline IBAN validation (mod-97) + country extraction.
const COUNTRIES: Record<string, string> = {
  AT: "Austria", DE: "Germany", CH: "Switzerland", LT: "Lithuania", LV: "Latvia", EE: "Estonia",
  GB: "United Kingdom", IE: "Ireland", NL: "Netherlands", BE: "Belgium", FR: "France", ES: "Spain",
  PT: "Portugal", IT: "Italy", PL: "Poland", CZ: "Czechia", SK: "Slovakia", HU: "Hungary",
  RO: "Romania", BG: "Bulgaria", HR: "Croatia", SI: "Slovenia", CY: "Cyprus", MT: "Malta",
  LU: "Luxembourg", GR: "Greece", FI: "Finland", SE: "Sweden", DK: "Denmark", NO: "Norway",
};

export function checkIban(input: string, claimedCountry?: string) {
  const iban = input.replace(/\s+/g, "").toUpperCase();
  const cc = iban.slice(0, 2);
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let valid = false;
  try {
    valid = /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban) && BigInt(numeric) % 97n === 1n;
  } catch { valid = false; }
  const country = COUNTRIES[cc] ?? cc;
  const flags: string[] = [];
  if (!valid) flags.push("IBAN checksum is invalid");
  if (claimedCountry && !country.toLowerCase().includes(claimedCountry.toLowerCase()))
    flags.push(`Account is in ${country}, but the company claims to be in ${claimedCountry}`);
  return { iban, valid, country, flags };
}
