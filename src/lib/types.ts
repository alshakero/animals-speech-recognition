export type PexelsVideo = {
  id: number;
  url: string;
  poster: string;
  width: number;
  height: number;
  duration: number;
  sourceUrl: string;
  authorName: string;
  authorUrl: string;
};

export type AnimalCommand = {
  id: string;
  animal: string;
  label: string;
  createdAt: string;
  spokenText?: string;
  confidence?: number;
  isLoading?: boolean;
  video: PexelsVideo | null;
  error?: string;
};

export type RoomEvent =
  | {
      type: "hello";
      data: {
        roomId: string;
        latest: AnimalCommand | null;
        phoneConnected: boolean;
      };
    }
  | {
      type: "animal";
      data: AnimalCommand;
    }
  | {
      type: "phone";
      data: {
        connected: boolean;
        connectedAt: string;
      };
    }
  | {
      type: "error";
      data: {
        message: string;
      };
    }
  | {
      type: "ping";
      data: {
        now: string;
      };
    };
