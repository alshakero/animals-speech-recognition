"use client";

import { QRCodeSVG } from "qrcode.react";
import { RefreshCw, Signal, Smartphone, Tv } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AnimalCommand } from "@/lib/types";

type ConnectionState = "connecting" | "online" | "offline";

export function TvDisplay() {
  const [roomId, setRoomId] = useState("");
  const [joinUrl, setJoinUrl] = useState("");
  const [latest, setLatest] = useState<AnimalCommand | null>(null);
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [isPhoneConnected, setIsPhoneConnected] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  const createRoom = useCallback(async () => {
    setConnection("connecting");
    setLatest(null);
    setIsPhoneConnected(false);
    setVideoReady(false);

    const response = await fetch("/api/rooms", {
      method: "POST",
    });
    const payload = (await response.json()) as { roomId: string };
    setRoomId(payload.roomId);
    setJoinUrl(`${window.location.origin}/phone?room=${payload.roomId}`);
  }, []);

  useEffect(() => {
    void createRoom();
  }, [createRoom]);

  useEffect(() => {
    if (!roomId) {
      return;
    }

    const source = new EventSource(`/api/rooms/${roomId}/events`);

    source.addEventListener("open", () => setConnection("online"));
    source.addEventListener("hello", (event) => {
      setConnection("online");
      const payload = JSON.parse((event as MessageEvent).data) as {
        latest: AnimalCommand | null;
        phoneConnected: boolean;
      };

      setIsPhoneConnected(payload.phoneConnected);

      if (payload.latest) {
        setLatest(payload.latest);
      }
    });
    source.addEventListener("animal", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as AnimalCommand;
      setVideoReady(false);
      setLatest(payload);
    });
    source.addEventListener("phone", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        connected: boolean;
      };
      setIsPhoneConnected(payload.connected);
    });
    source.addEventListener("error", () => setConnection("offline"));

    return () => {
      source.close();
    };
  }, [roomId]);

  const statusText = useMemo(() => {
    if (!latest) {
      return "Waiting for the first animal.";
    }

    if (latest.isLoading) {
      return "Finding a video.";
    }

    if (latest.error) {
      return latest.error;
    }

    return latest.spokenText ? `Heard "${latest.spokenText}".` : "Ready for the next animal.";
  }, [latest]);

  return (
    <main className="tv-page">
      <div className="video-stage" aria-hidden={!latest?.video}>
        {latest?.video ? (
          <video
            key={latest.video.url}
            className={`animal-video ${videoReady ? "is-ready" : ""}`}
            src={latest.video.url}
            poster={latest.video.poster}
            autoPlay
            loop
            muted
            playsInline
            onLoadedData={() => setVideoReady(true)}
          />
        ) : (
          <div className="poster-wash" />
        )}
        <div className="stage-shade" />
      </div>

      <section className="tv-shell">
        <div className="tv-main">
          <div className="eyebrow">
            <Tv size={22} aria-hidden="true" />
            Animal Theater
          </div>
          <h1 className="animal-title">{latest?.label ?? "Ready"}</h1>
          <p className="animal-status">{statusText}</p>
          {latest?.video ? (
            <p className="credit">
              <span>Video:</span>
              <a href={latest.video.sourceUrl} target="_blank" rel="noreferrer">
                {latest.video.authorName} on Pexels
              </a>
            </p>
          ) : null}
        </div>

        <aside className="join-panel" aria-label="Phone pairing">
          <div className="join-top">
            <span className="join-label">
              <Smartphone size={18} aria-hidden="true" />
              Phone
            </span>
            <span className={`connection ${connection === "offline" ? "is-offline" : ""}`}>
              <Signal size={16} aria-hidden="true" />
              {connection}
            </span>
          </div>
          <div className="room-code" aria-label={`Room code ${roomId}`}>
            {roomId || "-----"}
          </div>
          {joinUrl && !isPhoneConnected ? (
            <div className="qr-wrap">
              <QRCodeSVG value={joinUrl} size={208} marginSize={2} fgColor="#111312" bgColor="#f8faf8" />
            </div>
          ) : null}
          {isPhoneConnected ? (
            <div className="connected-wrap">
              <Smartphone size={44} aria-hidden="true" />
              <span>Connected</span>
            </div>
          ) : (
            <p className="join-url">{joinUrl}</p>
          )}
          <button className="primary-button" type="button" onClick={createRoom}>
            <RefreshCw size={19} aria-hidden="true" />
            New room
          </button>
        </aside>
      </section>
    </main>
  );
}
