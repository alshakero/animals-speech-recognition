import { addRoomClient, normalizeRoomId } from "@/lib/rooms";
import type { RoomEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(_: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId: rawRoomId } = await context.params;
  const roomId = normalizeRoomId(rawRoomId);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: RoomEvent) => {
        controller.enqueue(encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`));
      };

      const removeClient = addRoomClient(roomId, send);
      const heartbeat = setInterval(() => {
        send({
          type: "ping",
          data: {
            now: new Date().toISOString(),
          },
        });
      }, 15000);

      return () => {
        clearInterval(heartbeat);
        removeClient();
      };
    },
    cancel() {
      return undefined;
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream",
      "X-Accel-Buffering": "no",
    },
  });
}
