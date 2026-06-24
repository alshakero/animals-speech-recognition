import { ANIMALS, type AnimalEntry, normalizeAnimalName } from "./animals";

type Phrase = {
  animal: AnimalEntry;
  phrase: string;
  normalized: string;
  compact: string;
  soundex: string;
};

export type AnimalMatch = {
  accepted: boolean;
  animal: AnimalEntry | null;
  confidence: number;
  transcript: string;
  candidates: Array<{
    animal: string;
    confidence: number;
  }>;
};

const stopWords = new Set([
  "a",
  "an",
  "and",
  "animal",
  "animals",
  "at",
  "baby",
  "big",
  "can",
  "for",
  "i",
  "it",
  "little",
  "look",
  "me",
  "of",
  "please",
  "see",
  "show",
  "that",
  "the",
  "this",
  "to",
  "video",
  "want",
]);

const phrases: Phrase[] = ANIMALS.flatMap((animal) =>
  [animal.name, ...animal.aliases].map((phrase) => {
    const normalized = normalizeSpeech(phrase);
    return {
      animal,
      phrase,
      normalized,
      compact: normalized.replace(/\s/g, ""),
      soundex: soundex(normalized),
    };
  }),
);

export function matchAnimalFromSpeech(transcripts: string[]): AnimalMatch {
  const cleanedTranscripts = transcripts.map(normalizeSpeech).filter(Boolean);
  const scored = new Map<string, { animal: AnimalEntry; score: number; transcript: string }>();

  for (const transcript of cleanedTranscripts) {
    const windows = transcriptWindows(transcript);

    for (const phrase of phrases) {
      const score = Math.max(...windows.map((window) => scorePhrase(window, phrase)));
      const current = scored.get(phrase.animal.name);

      if (!current || score > current.score) {
        scored.set(phrase.animal.name, {
          animal: phrase.animal,
          score,
          transcript,
        });
      }
    }
  }

  const candidates = [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  const best = candidates[0];
  const second = candidates[1];

  if (!best) {
    return {
      accepted: false,
      animal: null,
      confidence: 0,
      transcript: "",
      candidates: [],
    };
  }

  const threshold = thresholdFor(best.animal.name);
  const hasEnoughMargin = !second || best.score >= 0.96 || best.score - second.score >= 0.035;
  const accepted = best.score >= threshold && hasEnoughMargin;

  return {
    accepted,
    animal: accepted ? best.animal : null,
    confidence: Math.round(best.score * 100),
    transcript: best.transcript,
    candidates: candidates.map((candidate) => ({
      animal: candidate.animal.name,
      confidence: Math.round(candidate.score * 100),
    })),
  };
}

export function normalizeSpeech(value: string) {
  return normalizeAnimalName(value)
    .split(" ")
    .filter((token) => token && !stopWords.has(token))
    .join(" ");
}

function transcriptWindows(transcript: string) {
  const tokens = transcript.split(" ").filter(Boolean);
  const windows = new Set<string>();

  if (transcript) {
    windows.add(transcript);
  }

  for (let size = 1; size <= Math.min(3, tokens.length); size += 1) {
    for (let index = 0; index <= tokens.length - size; index += 1) {
      windows.add(tokens.slice(index, index + size).join(" "));
    }
  }

  return [...windows];
}

function scorePhrase(window: string, phrase: Phrase) {
  if (!window) {
    return 0;
  }

  const compactWindow = window.replace(/\s/g, "");

  if (window === phrase.normalized || compactWindow === phrase.compact) {
    return 1;
  }

  if (window.includes(phrase.normalized) || phrase.normalized.includes(window)) {
    return phrase.compact.length <= 3 ? 0.9 : 0.94;
  }

  const editScore = similarity(compactWindow, phrase.compact);
  const soundScore = soundex(window) === phrase.soundex ? 0.83 : 0;
  const tokenScore = tokenSimilarity(window, phrase.normalized);
  const startsClose = compactWindow[0] === phrase.compact[0] || editScore >= 0.88;
  const rawScore = Math.max(editScore, soundScore, tokenScore);

  return startsClose ? rawScore : rawScore * 0.86;
}

function thresholdFor(animalName: string) {
  const compactLength = animalName.replace(/\s/g, "").length;

  if (compactLength <= 3) {
    return 0.92;
  }

  if (compactLength <= 4) {
    return 0.86;
  }

  if (compactLength <= 6) {
    return 0.78;
  }

  return 0.72;
}

function similarity(a: string, b: string) {
  const longest = Math.max(a.length, b.length);

  if (!longest) {
    return 1;
  }

  return 1 - levenshtein(a, b) / longest;
}

function tokenSimilarity(a: string, b: string) {
  const aTokens = a.split(" ");
  const bTokens = b.split(" ");

  if (aTokens.length !== bTokens.length || aTokens.length < 2) {
    return 0;
  }

  const total = aTokens.reduce((sum, token, index) => sum + similarity(token, bTokens[index]), 0);
  return total / aTokens.length;
}

function levenshtein(a: string, b: string) {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  const current = Array.from({ length: b.length + 1 }, () => 0);

  for (let aIndex = 1; aIndex <= a.length; aIndex += 1) {
    current[0] = aIndex;

    for (let bIndex = 1; bIndex <= b.length; bIndex += 1) {
      current[bIndex] =
        a[aIndex - 1] === b[bIndex - 1]
          ? previous[bIndex - 1]
          : Math.min(previous[bIndex - 1], previous[bIndex], current[bIndex - 1]) + 1;
    }

    for (let index = 0; index < previous.length; index += 1) {
      previous[index] = current[index];
    }
  }

  return previous[b.length];
}

function soundex(value: string) {
  const compact = value.replace(/[^a-z]/g, "");

  if (!compact) {
    return "";
  }

  const first = compact[0].toUpperCase();
  const codes: Record<string, string> = {
    b: "1",
    f: "1",
    p: "1",
    v: "1",
    c: "2",
    g: "2",
    j: "2",
    k: "2",
    q: "2",
    s: "2",
    x: "2",
    z: "2",
    d: "3",
    t: "3",
    l: "4",
    m: "5",
    n: "5",
    r: "6",
  };

  const tail = compact
    .slice(1)
    .split("")
    .map((letter) => codes[letter] ?? "0")
    .filter((code, index, all) => code !== "0" && code !== all[index - 1])
    .join("");

  return `${first}${tail}`.padEnd(4, "0").slice(0, 4);
}
