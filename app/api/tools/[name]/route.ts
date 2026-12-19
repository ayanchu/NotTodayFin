// All agent tools live here. The Python Percept worker calls POST /api/tools/<name>
// with JSON { room, ...args } and speaks the short JSON it gets back.
import { NextRequest, NextResponse } from "next/server";
import { addEntry } from "@/lib/dossier";
import { apifyWhois, domainAgeDays, olostepAnswer, olostepScrape, ethTxs, wei } from "@/lib/sources";
import { checkIban } from "@/lib/iban";
import { checkWallet, reportBody } from "@/lib/wallet";
import { labelFor } from "@/lib/labels";
import { launchInvestigation, CaseFacts } from "@/lib/grok";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Args = Record<string, string | undefined> & { room: string };
type Tool = (a: Args) => Promise<unknown>;

const tools: Record<string, Tool> = {
  // ---------------- Phase 1: check before paying ----------------
  async check_wallet({ room, address, chain_id }) {
    if (!address) return { error: "address required" };
    const r = await checkWallet(address, chain_id);
    const entry = addEntry({
      room, kind: "verdict", source: "Wallet check",
      title: `${r.verdict.toUpperCase()} · ${r.address.slice(0, 8)}…${r.address.slice(-4)}`,
      risk: r.risk, body: reportBody(r), data: r,
    });
    return { ...r, entry };
  },

  async check_iban({ room, iban, claimed_country }) {
    if (!iban) return { error: "iban required" };
    const r = checkIban(iban, claimed_country);
    const risk = r.flags.length ? 70 : 10;
    addEntry({ room, kind: "verdict", title: `IBAN ${r.iban.slice(0, 8)}…`, risk, data: r, source: "IBAN check" });
    return { ...r, risk };
  },

  async check_domain({ room, domain }) {
    if (!domain) return { error: "domain required" };
    const d = domain.replace(/^https?:\/\//, "").split("/")[0];
    const [whois, reputation] = await Promise.all([
      apifyWhois(d),
      olostepAnswer(`Is ${d} a known scam, fake investment or crypto platform? Is it on the Austrian FMA investor warning list or Watchlist Internet? Answer as JSON {scam_reports: boolean, warnings: string[], sources: string[]}`),
    ]);
    const age = domainAgeDays(whois);
    const flags: string[] = [];
    if (age !== null && age < 180) flags.push(`Domain registered only ${age} days ago`);
    const risk = Math.min(100, (age !== null && age < 180 ? 50 : 10) + (/true/.test(JSON.stringify(reputation)) ? 45 : 0));
    addEntry({ room, kind: "verdict", title: `Website ${d}`, risk, data: { ageDays: age, whois, reputation }, source: "Apify + Olostep" });
    return { domain: d, ageDays: age, flags, reputation, risk };
  },

  async snapshot_site({ room, url }) {
    if (!url) return { error: "url required" };
    const r = await olostepScrape(url.startsWith("http") ? url : `https://${url}`);
    addEntry({ room, kind: "finding", title: `Evidence snapshot of ${url}`, body: String((r as { page?: string }).page ?? ""), source: "Olostep" });
    return { saved: true };
  },

  // ---------------- Phase 2: live call ----------------
  async raise_alert({ room, reason, quote }) {
    addEntry({ room, kind: "alert", title: reason || "Possible scam call", body: quote, risk: 95, source: "Percept-1" });
    // Hook here: notify a family member (SMS/Telegram) if you have time.
    return { shown: true };
  },

  // ---------------- Phase 3: after the scam ----------------
  async trace_funds({ room, address }) {
    if (!address) return { error: "address required" };
    const hops: { from: string; to: string; eth: number; hash: string; label?: string }[] = [];
    let current = address.toLowerCase();
    for (let i = 0; i < 5; i++) {
      const out = (await ethTxs(current)).filter((t) => t.from.toLowerCase() === current && t.value !== "0");
      if (!out.length) break;
      const biggest = out.reduce((a, b) => (BigInt(b.value) > BigInt(a.value) ? b : a));
      const label = labelFor(biggest.to);
      hops.push({ from: current, to: biggest.to, eth: wei(biggest.value), hash: biggest.hash, label: label?.name });
      addEntry({ room, kind: "trace", title: `Hop ${i + 1}: ${wei(biggest.value)} ETH → ${label?.name ?? biggest.to.slice(0, 10) + "…"}`, data: hops[hops.length - 1], source: "Etherscan" });
      if (label) break;
      current = biggest.to.toLowerCase();
    }
    const end = hops[hops.length - 1];
    return { hops: hops.length, endsAt: end?.label ?? end?.to ?? null, freezable: !!end?.label };
  },

  async open_case(a) {
    const facts: CaseFacts = {
      room: a.room,
      summary: a.summary || "",
      amount: a.amount,
      currency: a.currency,
      txHash: a.tx_hash,
      scammerAddress: a.scammer_address,
      iban: a.iban,
      website: a.website,
      victimCountry: a.victim_country || "Austria",
    };
    const r = launchInvestigation(facts); // returns immediately; results stream to the dossier
    return { ...r, note: "Investigators are working. Results will appear in the case file within a few minutes." };
  },

  async add_checklist({ room, items }) {
    addEntry({ room, kind: "checklist", title: "Do this now", body: items, source: "Percept-1" });
    return { shown: true };
  },
};

export async function POST(req: NextRequest, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const tool = tools[name];
  if (!tool) return NextResponse.json({ error: `unknown tool ${name}` }, { status: 404 });
  const args = (await req.json()) as Args;
  try {
    return NextResponse.json(await tool(args));
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
