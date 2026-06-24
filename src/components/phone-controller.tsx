"use client";

import { Mic, MicOff, Search, Send, Smartphone, Tv } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ANIMALS, titleCaseAnimal } from "@/lib/animals";
import { type AnimalMatch, matchAnimalFromSpeech } from "@/lib/match-animal";

type SupportState = "checking" | "supported" | "unsupported";

const animalNames = ANIMALS.map((animal) => animal.name);

export function PhoneController() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRoom = searchParams.get("room")?.toUpperCase() ?? "";

  const [roomId, setRoomId] = useState(initialRoom);
  const [roomInput, setRoomInput] = useState(initialRoom);
  const [support, setSupport] = useState<SupportState>("checking");
  const [isListening, setIsListening] = useState(false);
  const [status, setStatus] = useState("Tap the microphone.");
  const [lastMatch, setLastMatch] = useState<AnimalMatch | null>(null);
  const [search, setSearch] = useState("");
  const [isSending, setIsSending] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldListenRef = useRef(false);
  const lastSentRef = useRef({ animal: "", at: 0 });

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    setSupport(SpeechRecognition ? "supported" : "unsupported");
  }, []);

  useEffect(() => {
    if (!roomId) {
      return;
    }

    const controller = new AbortController();

    void fetch(`/api/rooms/${roomId}/phone`, {
      method: "POST",
      signal: controller.signal,
    }).catch(() => {
      setStatus("Could not reach the TV.");
    });

    return () => {
      controller.abort();
    };
  }, [roomId]);

  const sendAnimal = useCallback(
    async (animal: string, spokenText?: string, confidence?: number) => {
      if (!roomId || isSending) {
        return;
      }

      const now = Date.now();
      const last = lastSentRef.current;

      if (last.animal === animal && now - last.at < 2600) {
        return;
      }

      lastSentRef.current = {
        animal,
        at: now,
      };
      setIsSending(true);
      setStatus(`Sending ${titleCaseAnimal(animal)}.`);

      try {
        const response = await fetch(`/api/rooms/${roomId}/command`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            animal,
            spokenText,
            confidence,
          }),
        });

        if (!response.ok) {
          const payload = (await response.json()) as { error?: string };
          setStatus(payload.error ?? "The TV did not accept that one.");
          return;
        }

        const payload = (await response.json()) as { ignored?: boolean };

        if (payload.ignored) {
          setStatus(`${titleCaseAnimal(animal)} is already on the TV.`);
          return;
        }

        if (navigator.vibrate) {
          navigator.vibrate(45);
        }

        setStatus(`${titleCaseAnimal(animal)} is on the TV.`);
      } catch {
        setStatus("Could not reach the TV.");
      } finally {
        setIsSending(false);
      }
    },
    [isSending, roomId],
  );

  const handleSpeechResult = useCallback(
    (event: SpeechRecognitionEventLike) => {
      const transcripts: string[] = [];

      for (let resultIndex = event.resultIndex; resultIndex < event.results.length; resultIndex += 1) {
        const result = event.results[resultIndex];

        for (let altIndex = 0; altIndex < Math.min(result.length, 5); altIndex += 1) {
          transcripts.push(result[altIndex].transcript);
        }
      }

      const match = matchAnimalFromSpeech(transcripts);
      setLastMatch(match);

      if (match.accepted && match.animal) {
        void sendAnimal(match.animal.name, match.transcript, match.confidence);
      } else if (match.transcript) {
        const best = match.candidates[0];
        setStatus(best ? `Maybe ${titleCaseAnimal(best.animal)}.` : "Listening.");
      }
    },
    [sendAnimal],
  );

  const startListening = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

    if (!SpeechRecognition || !roomId) {
      setSupport("unsupported");
      return;
    }

    const recognition = new SpeechRecognition();
    const SpeechGrammarList = window.SpeechGrammarList ?? window.webkitSpeechGrammarList;

    if (SpeechGrammarList) {
      const grammar = `#JSGF V1.0; grammar animals; public <animal> = ${animalNames.join(" | ")} ;`;
      const grammarList = new SpeechGrammarList();
      grammarList.addFromString(grammar, 1);
      recognition.grammars = grammarList;
    }

    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    recognition.onresult = handleSpeechResult;
    recognition.onerror = (event) => {
      setStatus(event.error === "not-allowed" ? "Microphone permission is blocked." : `Speech error: ${event.error}.`);
    };
    recognition.onend = () => {
      if (shouldListenRef.current) {
        window.setTimeout(() => {
          try {
            recognition.start();
          } catch {
            setIsListening(false);
          }
        }, 280);
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    shouldListenRef.current = true;
    setIsListening(true);
    setStatus("Listening.");

    try {
      recognition.start();
    } catch {
      setStatus("Speech recognition could not start.");
      setIsListening(false);
      shouldListenRef.current = false;
    }
  }, [handleSpeechResult, roomId]);

  const stopListening = useCallback(() => {
    shouldListenRef.current = false;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
    setStatus("Paused.");
  }, []);

  const joinRoom = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const nextRoom = roomInput.toUpperCase().replace(/[^A-Z2-9]/g, "");

      if (!nextRoom) {
        return;
      }

      setRoomId(nextRoom);
      router.replace(`/phone?room=${nextRoom}`);
    },
    [roomInput, router],
  );

  const filteredAnimals = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    if (!normalizedSearch) {
      return ANIMALS.slice(0, 24);
    }

    return ANIMALS.filter((animal) =>
      [animal.name, ...animal.aliases].some((phrase) => phrase.includes(normalizedSearch)),
    ).slice(0, 30);
  }, [search]);

  if (!roomId) {
    return (
      <main className="phone-page">
        <form className="join-form" onSubmit={joinRoom}>
          <label>
            Room code
            <input
              value={roomInput}
              onChange={(event) => setRoomInput(event.target.value.toUpperCase())}
              autoCapitalize="characters"
              autoComplete="off"
              inputMode="text"
              maxLength={8}
            />
          </label>
          <button className="primary-button" type="submit">
            <Tv size={19} aria-hidden="true" />
            Join TV
          </button>
        </form>
      </main>
    );
  }

  const bestCandidate = lastMatch?.candidates[0]?.animal;

  return (
    <main className="phone-page">
      <section className="phone-shell">
        <header className="phone-header">
          <div className="phone-title">
            <Smartphone size={25} aria-hidden="true" />
            <h1>Animal Remote</h1>
          </div>
          <span className="room-pill">{roomId}</span>
        </header>

        <section className={`listen-panel ${support === "unsupported" ? "unsupported" : ""}`}>
          <button
            className={`mic-button ${isListening ? "is-listening" : ""}`}
            type="button"
            aria-label={isListening ? "Stop listening" : "Start listening"}
            disabled={support !== "supported"}
            onClick={isListening ? stopListening : startListening}
          >
            {isListening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
          </button>
          <p className="status-line">
            {support === "unsupported" ? "Speech recognition is not available in this browser." : status}
          </p>
          <div className="match-readout">
            {lastMatch?.accepted && lastMatch.animal
              ? titleCaseAnimal(lastMatch.animal.name)
              : bestCandidate
                ? titleCaseAnimal(bestCandidate)
                : "Ready"}
          </div>
          <div className="phone-actions">
            <button className="secondary-button" type="button" onClick={() => setRoomId("")}>
              <Tv size={18} aria-hidden="true" />
              Change room
            </button>
            {lastMatch?.animal ? (
              <button
                className="secondary-button"
                type="button"
                disabled={isSending}
                onClick={() => lastMatch.animal && void sendAnimal(lastMatch.animal.name, lastMatch.transcript, lastMatch.confidence)}
              >
                <Send size={18} aria-hidden="true" />
                Send again
              </button>
            ) : null}
          </div>
        </section>

        <section className="animal-picker" aria-label="Animal picker">
          <label>
            <span className="join-label">
              <Search size={18} aria-hidden="true" />
              Animals
            </span>
            <input
              className="search-input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              autoCapitalize="none"
              autoComplete="off"
            />
          </label>
          <div className="animal-grid">
            {filteredAnimals.map((animal) => (
              <button
                className="animal-button"
                key={animal.name}
                type="button"
                disabled={isSending}
                onClick={() => void sendAnimal(animal.name)}
              >
                {titleCaseAnimal(animal.name)}
              </button>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
