# NOT TODAY

Voice + vision agent that protects people from scams across crypto and bank transfers:

1. **Check**: show a wallet, IBAN, website or chat; get a verdict before you pay.
2. **Live call**: put a suspicious call on speaker; the agent flags scam scripts in real time.
3. **SOS**: already scammed? It traces the money and a team of Grok Build investigators drafts the freeze request, bank recall and police report within minutes.

The agent never moves money. It checks, warns and prepares the paperwork.

## Stack: every sponsor does real work

| Piece | Role |
|---|---|
| **Percept-1 (Mazed)** | Full-duplex voice + vision: sees the shared screen/camera, listens during calls, calls tools |
| **Grok Build** | Runs *inside the product*: `open_case` launches 3 headless sub-agents (`grok -p`) in parallel: money tracer, site investigator, recovery-letter writer |
| **Apify** | WHOIS / domain age (`APIFY_WHOIS_ACTOR`); optional Apify MCP server for the Grok sub-agents |
| **Olostep** | `/v1/answers` live-web check against regulator warnings / scam reports; `/v1/scrapes` evidence snapshots |
| Etherscan v2 | Wallet history and money trail (Sepolia for the demo) |
| Next.js | UI, all tool logic (`app/api/tools/[name]`), live case file via SSE |

```
Browser (Next.js) ── LiveKit room ── Percept-1 worker (agent/agent.py, thin)
     ▲  SSE case file                         │ POST /api/tools/<name>
     └──────────── Next.js API ◀──────────────┘
                     ├─ Apify, Olostep, Etherscan
                     └─ spawn grok -p … ×3 → investigations/<room>/*/result.md → case file
```

Percept-1 currently ships only as a Python LiveKit plugin (Node.js planned), so the worker is a
~150-line Python file whose tools just forward to Next.js.

## Run

```bash
cp .env.example .env.local      # fill in keys
npm install
npm run dev                     # http://localhost:3000

cd agent
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python agent.py dev             # joins every new LiveKit room automatically
```

Check that Grok Build works headless on the machine that runs Next.js: `grok -p "say hi"`.
If the binary has another name, set `GROK_BIN`.

Run everything **locally** for the demo: `open_case` spawns local processes, which won't work on Vercel.

## Demo prep (do this before 17:00)

1. **Crypto trail on Sepolia:** victim wallet → "scammer" → hop 1 → hop 2 → an address you set as
   `DEMO_EXCHANGE_ADDRESS`. Get test ETH from a Sepolia faucet. `trace_funds` follows it live.
2. **Fake scam chat:** a screenshot of an "investment advisor" chat with a fake platform domain + IBAN.
3. **Live call:** a teammate plays a "bank employee" asking for the SMS code (speak English; Percept-1 is English-only).

## Things to verify first (15 min)

- `from livekit.plugins import mazed` import path and `RealtimeModel(voice="sophie")` match the Percept docs.
- The Apify WHOIS actor's input field (`domains`), on its Apify page; RDAP is the automatic fallback.
- Tool calls time out after 55 s in Percept, which is why `open_case` returns immediately and results stream in.
