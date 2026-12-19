// Known address labels. For the demo, put Sepolia addresses you control in .env
// and they will be shown as an "exchange" at the end of the money trail.
export function labelFor(address: string): { name: string; type: "exchange" | "mixer" | "scam" } | null {
  const a = address.toLowerCase();
  const demo = process.env.DEMO_EXCHANGE_ADDRESS?.toLowerCase();
  if (demo && a === demo) return { name: process.env.DEMO_EXCHANGE_NAME || "Exchange (demo)", type: "exchange" };
  const known: Record<string, { name: string; type: "exchange" | "mixer" | "scam" }> = {
    // mainnet examples, extend as needed
    "0x28c6c06298d514db089934071355e5743bf21d60": { name: "Binance 14", type: "exchange" },
    "0x21a31ee1afc51d94c2efccaa2092ad1028285549": { name: "Binance 15", type: "exchange" },
    "0x71660c4005ba85c37ccec55d0c4493e66fe775d3": { name: "Coinbase 1", type: "exchange" },
    "0xd90e2f925da726b50c4ed8d0fb90ad053324f31b": { name: "Tornado Cash Router", type: "mixer" },
  };
  return known[a] ?? null;
}
