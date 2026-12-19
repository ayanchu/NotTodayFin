"""
NOT TODAY — Percept-1 voice + vision worker. Thin by design: every tool just forwards to the
Next.js API (POST {NEXT_URL}/api/tools/<name>) where the real logic lives.

Run:  python agent.py dev
"""
import json
import os

import httpx
from dotenv import load_dotenv
from livekit import agents
from livekit.agents import Agent, AgentSession, RunContext, function_tool
from livekit.plugins import mazed  # pip install "livekit-plugins-mazed @ https://percept.mazed.ai/downloads/livekit_plugins_mazed-0.1.0-py3-none-any.whl"

load_dotenv("../.env.local")
load_dotenv("../.env")
NEXT_URL = os.getenv("NEXT_URL", "http://localhost:3000")

INSTRUCTIONS = """
You are NOT TODAY, a calm, fast fraud-protection agent. You can hear the user and see their
camera or shared screen. Speak English, short sentences, warm but direct.

You work in three modes, pick the one that fits:

1. CHECK (before paying): the user shows a chat, a payment request, a wallet address, an IBAN
   or a website. Read it from the screen. Call check_wallet / check_iban / check_domain as needed
   (several if several things are visible). Then give a clear verdict: safe, suspicious, or scam,
   with the top 2 reasons. Use snapshot_site to save evidence of a suspicious website.

2. LIVE CALL: the user puts a phone call on speaker. Stay SILENT while the caller talks.
   If you hear a scam script (asking for SMS/TAN codes, "safe account", remote-access apps like
   AnyDesk, urgency, buying crypto or gift cards, a "relative" in trouble asking for money),
   call raise_alert with a short reason and the exact quote. Do not speak during the call unless
   the user asks you directly.

3. SOS (after being scammed): be calm and reassuring. Ask only what you need: what happened,
   how much, crypto or bank transfer, the transaction hash or scammer address/IBAN, the website.
   Read details from the screen when shared. Then:
   - if crypto: call trace_funds with the scammer address and tell the user where the money went;
   - call open_case with everything you know (this starts three Grok Build investigators that
     write freeze/recall letters and a police report into the case file);
   - call add_checklist with 5 concrete steps for the next hour (call your bank, revoke wallet
     approvals, change passwords, uninstall remote-access apps, report to police).
   Tell the user what each investigator is doing while they work.

Hard rules: never ask for passwords, PINs, SMS codes or seed phrases. Never tell anyone to send
more money, "fees" or "taxes" to recover funds — that is always a second scam (recovery scam).
"""


async def call_tool(room: str, name: str, **kwargs) -> str:
    payload = {"room": room, **{k: v for k, v in kwargs.items() if v not in (None, "")}}
    async with httpx.AsyncClient(timeout=50) as client:
        r = await client.post(f"{NEXT_URL}/api/tools/{name}", json=payload)
    return json.dumps(r.json())[:12000]  # Percept truncates tool results beyond ~14 KB


class ScamSOS(Agent):
    def __init__(self, room: str):
        super().__init__(instructions=INSTRUCTIONS)
        self.room_name = room

    @function_tool
    async def check_wallet(self, context: RunContext, address: str, chain_id: str = "") -> str:
        """Deep-check a crypto wallet (ETH/EVM, Bitcoin, TRON) before the user sends money to it: age, history,
        who funded it, mixer or scam contacts, and live web scam reports. Read the address from the screen
        character by character. chain_id: EVM chain id if known (1 Ethereum, 56 BNB, 137 Polygon, 8453 Base)."""
        return await call_tool(self.room_name, "check_wallet", address=address, chain_id=chain_id)

    @function_tool
    async def check_iban(self, context: RunContext, iban: str, claimed_country: str = "") -> str:
        """Validate an IBAN and compare its country with the country the recipient claims to be in."""
        return await call_tool(self.room_name, "check_iban", iban=iban, claimed_country=claimed_country)

    @function_tool
    async def check_domain(self, context: RunContext, domain: str) -> str:
        """Check a website: domain age (Apify WHOIS) and scam reports / regulator warnings (Olostep live web)."""
        return await call_tool(self.room_name, "check_domain", domain=domain)

    @function_tool
    async def snapshot_site(self, context: RunContext, url: str) -> str:
        """Save a snapshot of a suspicious website as evidence in the case file."""
        return await call_tool(self.room_name, "snapshot_site", url=url)

    @function_tool
    async def raise_alert(self, context: RunContext, reason: str, quote: str = "") -> str:
        """Show a big red warning on the user's screen during a live call. Use the caller's exact words as quote."""
        return await call_tool(self.room_name, "raise_alert", reason=reason, quote=quote)

    @function_tool
    async def trace_funds(self, context: RunContext, address: str) -> str:
        """Follow stolen crypto forward from the scammer's address until it reaches an exchange."""
        return await call_tool(self.room_name, "trace_funds", address=address)

    @function_tool
    async def open_case(
        self,
        context: RunContext,
        summary: str,
        amount: str = "",
        currency: str = "",
        tx_hash: str = "",
        scammer_address: str = "",
        iban: str = "",
        website: str = "",
        victim_country: str = "Austria",
    ) -> str:
        """Start the investigation team (Grok Build sub-agents): money tracer, site investigator, recovery letters. Returns immediately."""
        return await call_tool(
            self.room_name, "open_case", summary=summary, amount=amount, currency=currency, tx_hash=tx_hash,
            scammer_address=scammer_address, iban=iban, website=website, victim_country=victim_country,
        )

    @function_tool
    async def add_checklist(self, context: RunContext, items: str) -> str:
        """Show the user a numbered checklist of what to do right now (one item per line)."""
        return await call_tool(self.room_name, "add_checklist", items=items)


async def entrypoint(ctx: agents.JobContext):
    await ctx.connect()
    session = AgentSession(llm=mazed.realtime.RealtimeModel(voice="sophie"))
    await session.start(room=ctx.room, agent=ScamSOS(ctx.room.name))
    await session.generate_reply(instructions="Greet the user in one short sentence as NOT TODAY and ask what's going on.")


if __name__ == "__main__":
    agents.cli.run_app(agents.WorkerOptions(entrypoint_fnc=entrypoint))
