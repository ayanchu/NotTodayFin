// Thin clients for Apify, Olostep, Etherscan, RDAP. Every function returns small JSON
// (Percept truncates tool results beyond ~14 KB and times tools out after 55 s).

const short = (s: string, n = 1500) => (s.length > n ? s.slice(0, n) + "…" : s);

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`timeout ${ms}ms`)), ms)),
  ]);
}

// ---------- Apify: WHOIS / domain age ----------
export async function apifyWhois(domain: string) {
  const token = process.env.APIFY_TOKEN;
  const actor = process.env.APIFY_WHOIS_ACTOR || "glitchbound~whois-domain-lookup";
  if (!token) return rdapWhois(domain);
  try {
    const res = await withTimeout(
      fetch(
        `https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?token=${token}&timeout=30`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // NOTE: check the actor's input schema on its Apify page; most WHOIS actors accept `domains`.
          body: JSON.stringify({ domains: [domain] }),
        }
      ),
      35000
    );
    const items = (await res.json()) as Record<string, unknown>[];
    const row = Array.isArray(items) ? items[0] : items;
    return { source: "Apify", raw: row };
  } catch {
    return rdapWhois(domain); // fallback so the demo never breaks
  }
}

export async function rdapWhois(domain: string) {
  const res = await withTimeout(fetch(`https://rdap.org/domain/${domain}`), 10000);
  const j = (await res.json()) as { events?: { eventAction: string; eventDate: string }[] };
  const reg = j.events?.find((e) => e.eventAction === "registration")?.eventDate;
  return { source: "RDAP", registered: reg ?? null };
}

export function domainAgeDays(whois: unknown): number | null {
  const s = JSON.stringify(whois);
  const m = s.match(/"(?:registered|registration\w*|created\w*|creationDate)"\s*:\s*"([^"]+)"/i);
  if (!m) return null;
  const d = new Date(m[1]);
  return isNaN(+d) ? null : Math.floor((Date.now() - +d) / 86400000);
}

// ---------- Olostep: live web answers + scrapes ----------
export async function olostepAnswer(task: string) {
  const key = process.env.OLOSTEP_API_KEY;
  if (!key) return { source: "Olostep", error: "OLOSTEP_API_KEY missing" };
  const res = await withTimeout(
    fetch("https://api.olostep.com/v1/answers", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ task }),
    }),
    45000
  );
  const j = await res.json();
  return { source: "Olostep", answer: short(JSON.stringify(j), 2500) };
}

export async function olostepScrape(url: string) {
  const key = process.env.OLOSTEP_API_KEY;
  if (!key) return { source: "Olostep", error: "OLOSTEP_API_KEY missing" };
  const res = await withTimeout(
    fetch("https://api.olostep.com/v1/scrapes", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url_to_scrape: url, formats: ["markdown"] }),
    }),
    45000
  );
  const j = await res.json();
  return { source: "Olostep", page: short(JSON.stringify(j), 2500) };
}

// ---------- Etherscan (v2 multichain API) ----------
export interface Tx { hash: string; from: string; to: string; value: string; timeStamp: string }

export async function ethTxs(address: string): Promise<Tx[]> {
  const chain = process.env.ETH_CHAIN_ID || "11155111";
  const key = process.env.ETHERSCAN_API_KEY || "";
  const url = `https://api.etherscan.io/v2/api?chainid=${chain}&module=account&action=txlist&address=${address}&sort=asc&apikey=${key}`;
  const res = await withTimeout(fetch(url), 15000);
  const j = (await res.json()) as { result: Tx[] | string };
  return Array.isArray(j.result) ? j.result : [];
}

export async function ethContractInfo(address: string) {
  const chain = process.env.ETH_CHAIN_ID || "11155111";
  const key = process.env.ETHERSCAN_API_KEY || "";
  const url = `https://api.etherscan.io/v2/api?chainid=${chain}&module=contract&action=getsourcecode&address=${address}&apikey=${key}`;
  const res = await withTimeout(fetch(url), 15000);
  const j = (await res.json()) as { result: { ContractName?: string }[] };
  const name = j.result?.[0]?.ContractName;
  return { isVerifiedContract: !!name, contractName: name || null };
}

export const wei = (v: string) => Number(BigInt(v)) / 1e18;
