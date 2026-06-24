import type { AnimalCommand, RoomEvent } from "./types";

type RoomClient = {
  id: string;
  send: (event: RoomEvent) => void;
};

type Room = {
  id: string;
  createdAt: number;
  latest: AnimalCommand | null;
  phoneConnected: boolean;
  phoneConnectedAt: string | null;
  clients: Set<RoomClient>;
};

declare global {
  var __animalRooms: Map<string, Room> | undefined;
}

const rooms = globalThis.__animalRooms ?? new Map<string, Room>();
globalThis.__animalRooms = rooms;

const roomAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const roomTtlMs = 1000 * 60 * 60 * 12;

export function createRoom() {
  pruneRooms();

  let id = "";

  do {
    id = Array.from({ length: 5 }, () => roomAlphabet[Math.floor(Math.random() * roomAlphabet.length)]).join("");
  } while (rooms.has(id));

  const room: Room = {
    id,
    createdAt: Date.now(),
    latest: null,
    phoneConnected: false,
    phoneConnectedAt: null,
    clients: new Set(),
  };

  rooms.set(id, room);
  return room;
}

export function getRoom(roomId: string) {
  return rooms.get(normalizeRoomId(roomId));
}

export function getOrCreateRoom(roomId: string) {
  const id = normalizeRoomId(roomId);
  const existing = rooms.get(id);

  if (existing) {
    return existing;
  }

  const room: Room = {
    id,
    createdAt: Date.now(),
    latest: null,
    phoneConnected: false,
    phoneConnectedAt: null,
    clients: new Set(),
  };

  rooms.set(id, room);
  return room;
}

export function normalizeRoomId(roomId: string) {
  return roomId.toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 8);
}

export function addRoomClient(roomId: string, send: RoomClient["send"]) {
  const room = getOrCreateRoom(roomId);
  const client: RoomClient = {
    id: crypto.randomUUID(),
    send,
  };

  room.clients.add(client);
  client.send({
    type: "hello",
    data: {
      roomId: room.id,
      latest: room.latest,
      phoneConnected: room.phoneConnected,
    },
  });

  return () => {
    room.clients.delete(client);
  };
}

export function publishAnimal(roomId: string, command: AnimalCommand) {
  const room = getOrCreateRoom(roomId);
  room.latest = command;
  broadcast(room, {
    type: "animal",
    data: command,
  });
}

export function markPhoneConnected(roomId: string) {
  const room = getRoom(roomId);

  if (!room) {
    return false;
  }

  room.phoneConnected = true;
  room.phoneConnectedAt = new Date().toISOString();
  broadcast(room, {
    type: "phone",
    data: {
      connected: true,
      connectedAt: room.phoneConnectedAt,
    },
  });

  return true;
}

function broadcast(room: Room, event: RoomEvent) {
  for (const client of room.clients) {
    try {
      client.send(event);
    } catch {
      room.clients.delete(client);
    }
  }
}

function pruneRooms() {
  const now = Date.now();

  for (const [id, room] of rooms) {
    if (!room.clients.size && now - room.createdAt > roomTtlMs) {
      rooms.delete(id);
    }
  }
}
