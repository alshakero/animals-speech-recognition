import { markPhoneConnected, normalizeRoomId } from "@/lib/rooms";

export async function POST(_: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId: rawRoomId } = await context.params;
  const roomId = normalizeRoomId(rawRoomId);
  const connected = markPhoneConnected(roomId);

  if (!connected) {
    return Response.json(
      {
        ok: false,
        error: "Room not found.",
      },
      { status: 404 },
    );
  }

  return Response.json({
    ok: true,
  });
}
