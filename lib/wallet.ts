// Deep crypto wallet check: EVM (Etherscan v2, any chain id) and Bitcoin (mempool.space).
// Returns a scored verdict with human-readable reasons.
import { olostepAnswer, wei } from "./sources";
import { labelFor } from "./labels";

export type Chain = "evm" | "btc" | "tron" | "unknown";

export function detectChain(address: string): Chain {
  const a = address.trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(a)) return "evm";
  if (/^(bc1[0-9a-z]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(a)) return "btc";
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)) return "tron";
  return "unknown";
}

const CHAIN_NAMES: Record<string, string> = {
  "1": "Ethereum", "11155111": "Sepolia testnet", "56": "BNB Chain", "137": "Polygon",
  "42161": "Arbitrum", "8453": "Base", "10": "Optimism",
};

async function timed<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]).catch(() => fallback);
}

async function es(params: Record<string, string>, chainId: string) {
  const q = new URLSearchParams({ chainid: chainId, apikey: process.env.ETHERSCAN_API_KEY || "", ...params });
  const r = await fetch(`https://api.etherscan.io/v2/api?${q}`);
  return (await r.json()) as { status?: string; result: unknown };
}

export interface WalletReport {
  address: string;
  chain: string;
  risk: number;
  verdict: "looks safe" | "suspicious" | "likely scam";
  ageDays: number | null;
  txCount: number;
  balance: string;
  firstFundedBy: string | null;
  isContract: boolean;
  label: string | null;
  flags: string[];
  good: string[];
  webReports: string | null;
}

// Local blocklist: put your demo scammer address in .env as DEMO_SCAMMER_ADDRESS
function blocklisted(a: string) {
  const list = (process.env.DEMO_SCAMMER_ADDRESS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes(a.toLowerCase());
}

async function webCheck(address: string) {
  const r = await timed(
    olostepAnswer(
      `Has the crypto address ${address} been reported as a scam, phishing, drainer or fraud address on Chainabuse, Etherscan, ScamSniffer or elsewhere? Answer as JSON {reported: boolean, details: string, sources: string[]}`
    ),
    25000,
    { source: "Olostep", answer: "" } as { source: string; answer?: string; error?: string }
  );
  const text = (r as { answer?: string }).answer || "";
  const reported = /"reported"\s*:\s*true/i.test(text);
  return { reported, text: text ? text.slice(0, 600) : null };
}

export async function checkWallet(rawAddress: string, chainIdArg?: string): Promise<WalletReport> {
  const address = rawAddress.trim();
  const chain = detectChain(address);
  const flags: string[] = [];
  const good: string[] = [];
  let risk = 0;

  if (chain === "unknown") {
    return { address, chain: "unknown", risk: 50, verdict: "suspicious", ageDays: null, txCount: 0, balance: "?", firstFundedBy: null, isContract: false, label: null, flags: ["This doesn't look like a valid ETH, BTC or TRON address — double-check every character"], good: [], webReports: null };
  }

  const web = webCheck(address); // runs in parallel

  let ageDays: number | null = null, txCount = 0, balance = "?", firstFundedBy: string | null = null, isContract = false;
  let chainName = "";

  if (chain === "evm") {
    const chainId = chainIdArg || process.env.ETH_CHAIN_ID || "1";
    chainName = CHAIN_NAMES[chainId] ?? `EVM chain ${chainId}`;
    const [txRes, balRes, codeRes] = await Promise.all([
      timed(es({ module: "account", action: "txlist", address, sort: "asc", page: "1", offset: "200" }, chainId), 15000, { result: [] }),
      timed(es({ module: "account", action: "balance", address, tag: "latest" }, chainId), 15000, { result: "0" }),
      timed(es({ module: "proxy", action: "eth_getCode", address, tag: "latest" }, chainId), 15000, { result: "0x" }),
    ]);
    const txs = (Array.isArray(txRes.result) ? txRes.result : []) as { from: string; to: string; value: string; timeStamp: string }[];
    txCount = txs.length;
    balance = `${wei(String(balRes.result || "0")).toFixed(4)} ETH`;
    isContract = typeof codeRes.result === "string" && codeRes.result.length > 2;
    if (txs[0]) ageDays = Math.floor((Date.now() - Number(txs[0].timeStamp) * 1000) / 86400000);
    const firstIn = txs.find((t) => t.to?.toLowerCase() === address.toLowerCase() && t.value !== "0");
    if (firstIn) firstFundedBy = firstIn.from;

    // counterparties with bad labels
    const badPeers = new Set<string>();
    for (const t of txs) {
      for (const peer of [t.from, t.to]) {
        const l = peer && labelFor(peer);
        if (l && (l.type === "mixer" || l.type === "scam")) badPeers.add(l.name);
        if (peer && blocklisted(peer) && peer.toLowerCase() !== address.toLowerCase()) badPeers.add("a reported scam wallet");
      }
    }
    if (badPeers.size) { risk += 35; flags.push(`Has transacted with ${[...badPeers].join(", ")}`); }

    if (firstFundedBy) {
      const l = labelFor(firstFundedBy);
      if (l?.type === "mixer") { risk += 30; flags.push(`First funded through a mixer (${l.name})`); }
      if (l?.type === "exchange") good.push(`First funded from ${l.name}`);
    }
    if (isContract) flags.push("This is a smart contract, not a person's wallet — sending tokens here may be irreversible");
  }

  if (chain === "btc") {
    chainName = "Bitcoin";
    const info = await timed(
      fetch(`https://mempool.space/api/address/${address}`).then((r) => r.json()),
      15000,
      null as null | { chain_stats: { tx_count: number; funded_txo_sum: number; spent_txo_sum: number } }
    );
    if (info) {
      txCount = info.chain_stats.tx_count;
      balance = `${((info.chain_stats.funded_txo_sum - info.chain_stats.spent_txo_sum) / 1e8).toFixed(6)} BTC`;
      if (txCount > 0 && txCount <= 25) {
        const txs = await timed(fetch(`https://mempool.space/api/address/${address}/txs`).then((r) => r.json()), 15000, [] as { status: { block_time?: number } }[]);
        const oldest = txs[txs.length - 1]?.status?.block_time;
        if (oldest) ageDays = Math.floor((Date.now() - oldest * 1000) / 86400000);
      }
    }
  }

  if (chain === "tron") {
    chainName = "TRON";
    flags.push("TRON (USDT-TRC20) is the most common network for investment and job scams — be extra careful");
    risk += 15;
  }

  // ---- generic signals ----
  const label = labelFor(address);
  if (label?.type === "exchange") { good.push(`Known ${label.name} address`); risk -= 20; }
  if (label?.type === "scam" || blocklisted(address)) { risk += 70; flags.push("Address is on a scam blocklist"); }

  if (ageDays !== null && ageDays < 7) { risk += 30; flags.push(`Brand new wallet: first activity ${ageDays} day(s) ago`); }
  else if (ageDays !== null && ageDays < 30) { risk += 15; flags.push(`Young wallet: ${ageDays} days old`); }
  else if (ageDays !== null && ageDays > 365) good.push(`Active for over ${Math.floor(ageDays / 365)} year(s)`);

  if (txCount === 0) { risk += 20; flags.push("No transaction history at all"); }
  else if (txCount < 5) { risk += 10; flags.push(`Only ${txCount} transactions`); }
  else if (txCount > 100) good.push(`${txCount}+ transactions`);

  const w = await web;
  if (w.reported) { risk += 45; flags.push("Reported online as a scam / phishing address (live web check)"); }

  risk = Math.max(3, Math.min(99, risk));
  const verdict = risk >= 65 ? "likely scam" : risk >= 30 ? "suspicious" : "looks safe";

  return { address, chain: chainName, risk, verdict, ageDays, txCount, balance, firstFundedBy, isContract, label: label?.name ?? null, flags, good, webReports: w.text };
}

export function reportBody(r: WalletReport) {
  const lines = [
    `Chain: ${r.chain}`,
    `Age: ${r.ageDays === null ? "unknown" : `${r.ageDays} days`} · ${r.txCount} txs · balance ${r.balance}`,
  ];
  if (r.firstFundedBy) lines.push(`First funded by: ${labelFor(r.firstFundedBy)?.name ?? r.firstFundedBy.slice(0, 12) + "…"}`);
  if (r.flags.length) lines.push("", ...r.flags.map((f) => `✕ ${f}`));
  if (r.good.length) lines.push("", ...r.good.map((g) => `✓ ${g}`));
  return lines.join("\n");
}
