import { findAnimal, titleCaseAnimal } from "@/lib/animals";
import { getCatalogAnimalVideo } from "@/lib/video-catalog";
import { getRoom, normalizeRoomId, publishAnimal } from "@/lib/rooms";
import type { AnimalCommand } from "@/lib/types";

type CommandBody = {
  animal?: string;
  spokenText?: string;
  confidence?: number;
};

export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId: rawRoomId } = await context.params;
  const roomId = normalizeRoomId(rawRoomId);
  const room = getRoom(roomId);

  if (!room) {
    return Response.json(
      {
        ok: false,
        error: "Room not found.",
      },
      { status: 404 },
    );
  }

  const body = (await request.json()) as CommandBody;
  const animal = findAnimal(body.animal ?? "");

  if (!animal) {
    return Response.json(
      {
        ok: false,
        error: "Animal not recognized.",
      },
      { status: 400 },
    );
  }

  if (room.latest?.animal === animal.name && room.latest.video) {
    return Response.json({
      ok: true,
      ignored: true,
      command: room.latest,
    });
  }

  const result = getCatalogAnimalVideo(animal.name);
  const command: AnimalCommand = {
    id: crypto.randomUUID(),
    animal: animal.name,
    label: titleCaseAnimal(animal.name),
    createdAt: new Date().toISOString(),
    spokenText: body.spokenText,
    confidence: body.confidence,
    isLoading: false,
    video: result.video,
    error: result.error,
  };

  publishAnimal(roomId, command);

  return Response.json({
    ok: !result.error,
    command,
  });
}
