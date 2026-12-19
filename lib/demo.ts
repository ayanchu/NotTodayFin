// Sample case file for /?demo=1 — useful for styling and as a backup for the pitch video.
import type { DossierEntry } from "./dossier";

const base = { room: "demo", ts: 0 };
export const DEMO_ENTRIES: DossierEntry[] = [
  { ...base, id: "a1", kind: "alert", title: "Caller asks for your SMS code", body: "just read me the six digits so we can secure your account", risk: 95, source: "Percept-1" },
  { ...base, id: "v1", kind: "verdict", title: "Website novax-trade.io", risk: 92, source: "Apify + Olostep", data: { flags: ["Domain registered 19 days ago", "Listed on the FMA investor warning list", "3 scam reports on Watchlist Internet"] } },
  { ...base, id: "w1", kind: "verdict", title: "LIKELY SCAM · 0x7a1c3e…9f02", risk: 94, source: "Wallet check",
    body: "Chain: Ethereum\nAge: 4 days · 3 txs · balance 12.4100 ETH\nFirst funded by: Tornado Cash Router\n\n✕ Address is on a scam blocklist\n✕ First funded through a mixer (Tornado Cash Router)\n✕ Brand new wallet: first activity 4 day(s) ago\n✕ Reported online as a scam / phishing address (live web check)" },
  { ...base, id: "v2", kind: "verdict", title: "IBAN LT12 1000…", risk: 70, source: "IBAN check", data: { flags: ["Account is in Lithuania, but the company claims to be in Austria"] } },
  { ...base, id: "t1", kind: "trace", title: "Hop 1", source: "Etherscan", data: { to: "0x9a3f21c0de55", eth: 0.5 } },
  { ...base, id: "t2", kind: "trace", title: "Hop 2", source: "Etherscan", data: { to: "0x41bb07e2a1f0", eth: 0.49 } },
  { ...base, id: "t3", kind: "trace", title: "Hop 3", source: "Etherscan", data: { to: "0x7c2e", eth: 0.48, label: "Binance (demo label)" } },
  { ...base, id: "g1", kind: "agent", title: "Money tracer: started", source: "Grok Build" },
  { ...base, id: "g2", kind: "agent", title: "Site investigator: started", source: "Grok Build" },
  {
    ...base, id: "l1", kind: "letter", title: "Recovery letters: done", source: "Grok Build",
    body: `1. TO: compliance@binance.com
Subject: Urgent freeze request — fraud proceeds, 0.48 ETH
Funds stolen in an investment scam on 18.12.2026 reached your deposit address 0x7c2e…
Tx hashes: 0xab12…, 0xcd34…, 0xef56…  Please freeze and preserve KYC records.

2. TO: my bank — Rückruf / SEPA recall due to fraud
I request the recall of my transfer of €2,000 on 18.12.2026 to LT12 1000 0111 0100 1000…

3. Police report (Anzeige) — draft attached.`,
  },
  { ...base, id: "c1", kind: "checklist", title: "Do this now", source: "Percept-1", body: "1. Call your bank's fraud line\n2. Send the freeze email to the exchange\n3. Revoke wallet approvals (revoke.cash)\n4. Uninstall AnyDesk, change passwords\n5. File the police report" },
];
