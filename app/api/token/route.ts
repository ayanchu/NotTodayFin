// Mints a LiveKit join token for the browser user. The Python agent worker is
// auto-dispatched into every new room by LiveKit.
import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";

export async function GET(req: NextRequest) {
  const room = req.nextUrl.searchParams.get("room") || `case-${Date.now()}`;
  const identity = `user-${Math.random().toString(36).slice(2, 8)}`;
  const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, { identity, ttl: "2h" });
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  return NextResponse.json({ token: await at.toJwt(), room, url: process.env.NEXT_PUBLIC_LIVEKIT_URL });
}
