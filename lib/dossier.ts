// In-memory case file ("dossier") per LiveKit room, streamed to the browser via SSE.
import { EventEmitter } from "events";

export type DossierKind =
  | "verdict"   // risk verdict for something checked
  | "alert"     // red banner during a live call
  | "finding"   // a fact found by a tool / sub-agent
  | "trace"     // money trail hops
  | "letter"    // drafted letter / report
  | "checklist" // what to do now
  | "agent";    // Grok Build sub-agent status

export interface DossierEntry {
  id: string;
  room: string;
  kind: DossierKind;
  title: string;
  body?: string;
  data?: unknown;
  risk?: number; // 0..100
  source?: string; // "Apify", "Olostep", "Etherscan", "Grok Build", "Percept-1"
  ts: number;
}

type Store = { entries: Map<string, DossierEntry[]>; bus: EventEmitter };
const g = globalThis as unknown as { __dossier?: Store };
if (!g.__dossier) {
  const bus = new EventEmitter();
  bus.setMaxListeners(100);
  g.__dossier = { entries: new Map(), bus };
}
const store = g.__dossier;

export function addEntry(e: Omit<DossierEntry, "id" | "ts">): DossierEntry {
  const entry: DossierEntry = { ...e, id: crypto.randomUUID(), ts: Date.now() };
  const list = store.entries.get(e.room) ?? [];
  list.push(entry);
  store.entries.set(e.room, list);
  store.bus.emit(e.room, entry);
  return entry;
}

export function getEntries(room: string): DossierEntry[] {
  return store.entries.get(room) ?? [];
}

export function subscribe(room: string, fn: (e: DossierEntry) => void) {
  store.bus.on(room, fn);
  return () => store.bus.off(room, fn);
}
