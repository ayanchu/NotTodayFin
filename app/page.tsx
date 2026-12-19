"use client";
import { useEffect, useState } from "react";
import { LiveKitRoom, RoomAudioRenderer, ControlBar, useVoiceAssistant } from "@livekit/components-react";
import type { DossierEntry } from "@/lib/dossier";
import { Mix } from "@/components/Mix";
import { Iris } from "@/components/Iris";
import { CameraPreview } from "@/components/CameraPreview";
import { DEMO_ENTRIES } from "@/lib/demo";

const KIND_LABEL: Record<DossierEntry["kind"], string> = {
  verdict: "Verdict",
  alert: "Alert",
  finding: "Finding",
  trace: "Money trail",
  letter: "Ready to send",
  checklist: "Checklist",
  agent: "Investigator",
};

const STATE_TEXT: Record<string, string> = {
  idle: "asleep",
  disconnected: "asleep",
  connecting: "waking up",
  initializing: "waking up",
  listening: "listening",
  thinking: "thinking",
  speaking: "speaking",
};

function AgentState({ onState }: { onState: (s: string) => void }) {
  const { state } = useVoiceAssistant();
  useEffect(() => onState(state), [state, onState]);
  return null;
}

const pad = (n: number) => String(n).padStart(2, "0");

export default function Home() {
  const [conn, setConn] = useState<{ token: string; room: string; url: string } | null>(null);
  const [entries, setEntries] = useState<DossierEntry[]>([]);
  const [agentState, setAgentState] = useState("idle");
  const [demo, setDemo] = useState(false);
  const [wallet, setWallet] = useState("");
  const [checking, setChecking] = useState(false);

  async function checkWallet(e: React.FormEvent) {
    e.preventDefault();
    if (!wallet.trim() || checking) return;
    setChecking(true);
    try {
      const r = await fetch("/api/tools/check_wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: conn?.room ?? "local", address: wallet.trim() }),
      });
      const j = await r.json();
      // with a live session the entry arrives through the case-file stream; otherwise add it here
      if (!conn && j.entry) setEntries((prev) => [...prev, j.entry]);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("demo") === "1") {
      setDemo(true);
      setAgentState("speaking");
      setEntries(DEMO_ENTRIES.map((e) => ({ ...e, ts: Date.now() })));
    }
  }, []);

  async function start() {
    const r = await fetch("/api/token");
    setConn(await r.json());
    setAgentState("connecting");
  }

  useEffect(() => {
    if (!conn) return;
    const es = new EventSource(`/api/dossier?room=${encodeURIComponent(conn.room)}`);
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as DossierEntry;
      setEntries((prev) => (prev.some((p) => p.id === e.id) ? prev : [...prev, e]));
    };
    return () => es.close();
  }, [conn]);

  const alert = [...entries].reverse().find((e) => e.kind === "alert" && (demo || Date.now() - e.ts < 60000));
  const hops = entries.filter((e) => e.kind === "trace");
  const cards = entries.filter((e) => e.kind !== "trace" && e.kind !== "alert").reverse();
  const total = cards.length;

  return (
    <>
      <header className="top">
        <div className="brand">NOT TODAY<span>voice + vision agent against fraud</span></div>
        <div className="mono">grok build hackathon · vienna · 18.12.2026</div>
      </header>

      <div className="wrap">
        {/* ---------------- left ---------------- */}
        <aside className="left">
          <span className="mono counter">01/03</span>
          <div className="hero"><Mix text={"NOT\nTODAY"} /></div>
          <p className="small lead">
            <span className="hl">Show it, say it, stay safe.</span> An agent that sees your screen and hears your calls —
            before you pay, during the call, and after the money is gone.
          </p>

          <div className="eye">
            <Iris state={agentState} />
            <div className="state">
              {STATE_TEXT[agentState] ?? agentState}
              <small>percept-1 · {conn || demo ? "in session" : "offline"}</small>
            </div>
          </div>

          <div className="modes">
            {[
              ["Check", "Wallet, IBAN, website or chat — is it safe to pay?"],
              ["Live call", "Put the call on speaker. It flags scam scripts in real time."],
              ["SOS", "Already paid? It traces the money and drafts every letter."],
            ].map(([t, d], i) => (
              <div className="mode" key={t}>
                <span className="n">{pad(i + 1)}</span>
                <div>
                  <b>{t}</b>
                  <span className="small">{d}</span>
                </div>
                {i === 0 && <span className="cross" />}
              </div>
            ))}
          </div>

          {!conn ? (
            <button className="btn" onClick={start}>
              start session <span>→</span>
            </button>
          ) : (
            <LiveKitRoom serverUrl={conn.url} token={conn.token} connect audio video={false}>
              <RoomAudioRenderer />
              <AgentState onState={setAgentState} />
              <CameraPreview />
              <ControlBar
                controls={{ microphone: true, camera: true, screenShare: true, leave: true, chat: false }}
                variation="minimal"
              />
            </LiveKitRoom>
          )}

          <div className="foot">
            <span className="mono">percept-1 · grok build · apify · olostep</span>
            <span className="mono">↗</span>
          </div>
        </aside>

        {/* ---------------- right ---------------- */}
        <main className="right">
          <div className="head">
            <Mix text="Case file" />
            <span className="mono">{pad(total)}/∞ entries</span>
          </div>

          <form className="wcheck" onSubmit={checkWallet}>
            <span className="hl small">Wallet check</span>
            <div className="wrow">
              <input
                value={wallet}
                onChange={(e) => setWallet(e.target.value)}
                placeholder="Paste a wallet address before you send — 0x…, bc1…, T…"
                spellCheck={false}
              />
              <button type="submit" disabled={checking}>{checking ? "checking…" : "check →"}</button>
            </div>
            <span className="mono">ETH · BNB · Polygon · Base · Bitcoin · TRON — age, history, funders, mixers, live scam reports</span>
          </form>

          {alert && (
            <div className="alert">
              <span className="big">!!</span>
              <span className="t">{alert.title}</span>
              {alert.body && <span className="q">“{alert.body}” — hang up now.</span>}
            </div>
          )}

          {hops.length > 0 && (
            <section className="trace">
              <span className="cross" />
              <div className="meta" style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="hl small">Money trail</span>
                <span className="mono">etherscan · {hops.length} hops</span>
              </div>
              <div className="row">
                <span className="node">victim</span>
                {hops.map((h) => {
                  const d = h.data as { to: string; eth: number; label?: string };
                  return (
                    <span key={h.id} style={{ display: "contents" }}>
                      <span className="edge">{d.eth} ETH</span>
                      <span className={`node ${d.label ? "end" : ""}`}>{d.label ?? d.to.slice(0, 10) + "…"}</span>
                    </span>
                  );
                })}
              </div>
            </section>
          )}

          {total === 0 ? (
            <div className="empty">
              <Mix text="Nothing yet" />
              <p className="small" style={{ maxWidth: 420, marginTop: 18 }}>
                Start a session and tell the agent what&apos;s going on. Share your screen with the chat,
                payment request or transaction — findings land here as they come in.
              </p>
            </div>
          ) : (
            <div className="cards">
              {cards.map((e, i) => (
                <article className={`card ${e.kind}`} key={e.id}>
                  <div className="meta">
                    <span className="hl small">{KIND_LABEL[e.kind]}</span>
                    <span className="mono">
                      {pad(total - i)}/{pad(total)} · {e.source}
                    </span>
                  </div>
                  <div className="title">{e.title}</div>
                  {typeof e.risk === "number" && (
                    <div className={`risk ${e.risk >= 70 ? "hi" : e.risk >= 40 ? "mid" : "lo"}`}>
                      {e.risk}%<span>scam risk</span>
                    </div>
                  )}
                  {e.body && <pre>{e.body}</pre>}
                  {!e.body && e.data != null && e.kind !== "verdict" && <pre>{JSON.stringify(e.data, null, 2)}</pre>}
                  {e.kind === "verdict" && Array.isArray((e.data as { flags?: string[] })?.flags) && (
                    <pre>{((e.data as { flags: string[] }).flags).map((f) => `— ${f}`).join("\n")}</pre>
                  )}
                  {i === 0 && <span className="cross" />}
                </article>
              ))}
            </div>
          )}
        </main>
      </div>
    </>
  );
}
