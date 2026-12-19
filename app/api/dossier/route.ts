// Server-Sent Events stream of the case file for one room.
import { NextRequest } from "next/server";
import { getEntries, subscribe } from "@/lib/dossier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const room = req.nextUrl.searchParams.get("room");
  if (!room) return new Response("room required", { status: 400 });
  const enc = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (e: unknown) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      getEntries(room).forEach(send);
      const unsub = subscribe(room, send);
      const ping = setInterval(() => controller.enqueue(enc.encode(": ping\n\n")), 15000);
      req.signal.addEventListener("abort", () => {
        unsub();
        clearInterval(ping);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
  });
}
