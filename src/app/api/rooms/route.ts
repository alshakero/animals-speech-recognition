import { createRoom } from "@/lib/rooms";

export async function POST() {
  const room = createRoom();

  return Response.json({
    roomId: room.id,
  });
}
