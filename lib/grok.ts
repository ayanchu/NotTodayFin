// Launches Grok Build headless sub-agents (`grok -p "<prompt>"`) in parallel.
// Each sub-agent works in its own folder under investigations/<room>/<role>,
// and its output is streamed into the dossier as it arrives.
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { addEntry } from "./dossier";

export interface CaseFacts {
  room: string;
  summary: string;          // what happened, in the victim's words
  amount?: string;
  currency?: string;
  txHash?: string;
  scammerAddress?: string;
  iban?: string;
  website?: string;
  victimCountry?: string;
}

const ROLES: { role: string; title: string; prompt: (c: CaseFacts) => string }[] = [
  {
    role: "money-tracer",
    title: "Money tracer",
    prompt: (c) => `You are a blockchain investigator helping a fraud victim.
Case facts are in case.json. ${c.scammerAddress ? `Start from address ${c.scammerAddress}.` : "No crypto address given; say so and stop."}
Use the Etherscan v2 API (chainid=${process.env.ETH_CHAIN_ID || "11155111"}, key in env ETHERSCAN_API_KEY) to follow the funds forward, max 5 hops, always following the largest outgoing transfer.
Identify if funds reach a known exchange or mixer.
Write result.md: a short hop list (address, amount, tx hash) and which exchange could freeze the funds. Max 25 lines.`,
  },
  {
    role: "site-investigator",
    title: "Site investigator",
    prompt: (c) => `You are a fraud investigator. Case facts are in case.json.
${c.website ? `Investigate ${c.website}.` : "No website given; investigate any platform names mentioned in the summary."}
Check: domain age, whether it imitates a real brand, whether it appears on the Austrian FMA investor warning list, Watchlist Internet, or scam reports online. Use web search (and the Apify MCP tools if available).
Write result.md: verdict (scam likelihood 0-100), the 3-5 strongest evidence points with source URLs. Max 25 lines.`,
  },
  {
    role: "lawyer",
    title: "Recovery letters",
    prompt: (c) => `You help a fraud victim${c.victimCountry ? ` in ${c.victimCountry}` : ""} act within the first hours. Case facts are in case.json.
Write result.md with these sections, each ready to copy and send, in English (add German for Austria):
1. Email to the receiving exchange's compliance team asking to freeze the funds (include tx hashes / addresses from case.json) — only if crypto.
2. Request to the victim's own bank to recall the transfer (SEPA recall due to fraud) — only if bank transfer.
3. Short police report draft.
4. A 5-item checklist of what to do in the next hour.
Never tell the victim to send more money. Keep it under 80 lines.`,
  },
];

export function launchInvestigation(facts: CaseFacts) {
  const bin = process.env.GROK_BIN || "grok";
  const base = path.join(process.cwd(), "investigations", facts.room.replace(/[^\w-]/g, "_"));

  for (const r of ROLES) {
    const dir = path.join(base, r.role);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "case.json"), JSON.stringify(facts, null, 2));

    addEntry({ room: facts.room, kind: "agent", title: `${r.title}: started`, source: "Grok Build" });

    const child = spawn(bin, ["-p", r.prompt(facts)], { cwd: dir, env: process.env });
    let out = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (out += d.toString()));
    child.on("error", (err) =>
      addEntry({ room: facts.room, kind: "agent", title: `${r.title}: failed to start`, body: String(err), source: "Grok Build" })
    );
    child.on("close", (code) => {
      const resultFile = path.join(dir, "result.md");
      const body = fs.existsSync(resultFile) ? fs.readFileSync(resultFile, "utf8") : out.slice(-4000);
      addEntry({
        room: facts.room,
        kind: r.role === "lawyer" ? "letter" : "finding",
        title: `${r.title}: ${code === 0 ? "done" : `exited ${code}`}`,
        body,
        source: "Grok Build",
      });
    });
  }
  return { started: ROLES.map((r) => r.title) };
}
