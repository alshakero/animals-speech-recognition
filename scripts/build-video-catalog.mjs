import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const animalsPath = path.join(root, "src/lib/animals.ts");
const catalogPath = path.join(root, "src/data/video-catalog.json");
const optional = process.argv.includes("--if-key");
const force = process.argv.includes("--force");
const maxVideosPerAnimal = Number(readArg("--videos") ?? "3");
const delayMs = Number(readArg("--delay-ms") ?? "160");

loadEnvFile(path.join(root, ".env"));
loadEnvFile(path.join(root, ".env.local"));

const dictionary = await readDictionary();

if (dictionary.stats.total < 150) {
  throw new Error(`Dictionary has ${dictionary.stats.total} entries; expected at least 150.`);
}

if (dictionary.stats.insects < 20) {
  throw new Error(`Dictionary has ${dictionary.stats.insects} insects; expected around 25.`);
}

const apiKey = process.env.PEXELS_API_KEY;
const existingCatalog = await readExistingCatalog();

if (!apiKey) {
  if (!existingCatalog) {
    await writeCatalog(makeCatalog(dictionary, new Map(), "empty"));
  }

  if (optional) {
    const existingVideos = existingCatalog ? countCataloged(existingCatalog) : 0;
    console.log(`[catalog] PEXELS_API_KEY not set; kept local catalog with ${existingVideos} cataloged entries.`);
    process.exit(0);
  }

  throw new Error("PEXELS_API_KEY is required. Add it to .env.local or export it before running catalog:build.");
}

const existingByAnimal = new Map(
  Object.entries(existingCatalog?.animals ?? {}).map(([name, item]) => [name, item.videos ?? []]),
);
const videoMap = new Map();
let completed = 0;

for (const animal of dictionary.animals) {
  const existingVideos = existingByAnimal.get(animal.name) ?? [];

  if (!force && existingVideos.length) {
    videoMap.set(animal.name, existingVideos.slice(0, maxVideosPerAnimal));
    completed += 1;
    continue;
  }

  const videos = await fetchPexelsVideos(animal, apiKey, maxVideosPerAnimal);
  videoMap.set(animal.name, videos);
  completed += 1;

  console.log(
    `[catalog] ${String(completed).padStart(3, " ")}/${dictionary.animals.length} ${animal.name}: ${videos.length} video${videos.length === 1 ? "" : "s"}`,
  );

  if (completed % 10 === 0) {
    await writeCatalog(makeCatalog(dictionary, videoMap, "pexels"));
  }

  await sleep(delayMs);
}

const catalog = makeCatalog(dictionary, videoMap, "pexels");
await writeCatalog(catalog);

console.log(
  `[catalog] wrote ${catalog.stats.cataloged}/${catalog.stats.total} entries (${catalog.stats.insects} insects in dictionary) to ${path.relative(root, catalogPath)}`,
);

function readArg(name) {
  const exact = process.argv.find((arg) => arg.startsWith(`${name}=`));

  if (exact) {
    return exact.slice(name.length + 1);
  }

  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return;
  }

  const text = readFileSync(filePath, "utf8");

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);

    if (!match || process.env[match[1]]) {
      continue;
    }

    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

async function readDictionary() {
  const source = await readFile(animalsPath, "utf8");
  const animalNames = extractStringArray(source, "animalNames");
  const insectNames = new Set(extractStringArray(source, "insectNames"));
  const searchOverrides = extractObject(source, "searchOverrides");

  const animals = animalNames.map((name) => {
    const category = insectNames.has(name) ? "insect" : "animal";

    return {
      name,
      label: titleCase(name),
      category,
      search: searchOverrides[name] ?? (category === "insect" ? `${name} insect macro` : `${name} animal wildlife`),
    };
  });

  return {
    animals,
    stats: {
      total: animals.length,
      animals: animals.filter((animal) => animal.category === "animal").length,
      insects: animals.filter((animal) => animal.category === "insect").length,
    },
  };
}

function extractStringArray(source, variableName) {
  const match = source.match(new RegExp(`const ${variableName} = \\[([\\s\\S]*?)\\] as const;`));

  if (!match) {
    throw new Error(`Could not find ${variableName} in animals.ts.`);
  }

  return [...match[1].matchAll(/"([^"]+)"/g)].map((entry) => entry[1]);
}

function extractObject(source, variableName) {
  const start = source.indexOf(`const ${variableName}`);

  if (start < 0) {
    throw new Error(`Could not find ${variableName} in animals.ts.`);
  }

  const equalsIndex = source.indexOf("=", start);
  const objectStart = source.indexOf("{", equalsIndex);
  let depth = 0;

  for (let index = objectStart; index < source.length; index += 1) {
    const char = source[index];

    if (char === "{") {
      depth += 1;
    }

    if (char === "}") {
      depth -= 1;

      if (depth === 0) {
        const objectText = source.slice(objectStart, index + 1);
        return Function(`"use strict"; return (${objectText});`)();
      }
    }
  }

  throw new Error(`Could not parse ${variableName} in animals.ts.`);
}

async function readExistingCatalog() {
  if (!existsSync(catalogPath)) {
    return null;
  }

  return JSON.parse(await readFile(catalogPath, "utf8"));
}

function makeCatalog(dictionary, videoMap, source) {
  const animals = Object.fromEntries(
    dictionary.animals.map((animal) => [
      animal.name,
      {
        ...animal,
        videos: videoMap.get(animal.name) ?? [],
      },
    ]),
  );
  const cataloged = Object.values(animals).filter((animal) => animal.videos.length > 0).length;

  return {
    schemaVersion: 1,
    generatedAt: source === "pexels" ? new Date().toISOString() : null,
    source,
    stats: {
      ...dictionary.stats,
      cataloged,
      missing: dictionary.stats.total - cataloged,
    },
    animals,
  };
}

async function writeCatalog(catalog) {
  await mkdir(path.dirname(catalogPath), { recursive: true });
  const tempPath = `${catalogPath}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(catalog, null, 2)}\n`);
  await rename(tempPath, catalogPath);
}

async function fetchPexelsVideos(animal, apiKey, limit) {
  const params = new URLSearchParams({
    query: animal.search,
    orientation: "landscape",
    per_page: "12",
  });

  const response = await fetch(`https://api.pexels.com/videos/search?${params.toString()}`, {
    headers: {
      Authorization: apiKey,
    },
  });

  if (!response.ok) {
    throw new Error(`Pexels returned ${response.status} for ${animal.name}.`);
  }

  const payload = await response.json();
  return (payload.videos ?? [])
    .map(toVideoChoice)
    .filter(Boolean)
    .slice(0, limit);
}

function toVideoChoice(result) {
  const file = (result.video_files ?? [])
    .filter((candidate) => candidate.file_type === "video/mp4" && candidate.width >= candidate.height)
    .sort((a, b) => scoreFile(b) - scoreFile(a))[0];

  if (!file) {
    return null;
  }

  return {
    id: result.id,
    url: file.link,
    poster: result.image,
    width: file.width,
    height: file.height,
    duration: result.duration,
    sourceUrl: result.url,
    authorName: result.user?.name ?? "Pexels creator",
    authorUrl: result.user?.url ?? "https://www.pexels.com",
  };
}

function scoreFile(file) {
  const widthScore = file.width >= 1280 && file.width <= 1920 ? 40 : 0;
  const qualityScore = file.quality === "hd" ? 30 : 0;
  const sizeScore = Math.min(file.width, 1920) / 80;

  return widthScore + qualityScore + sizeScore;
}

function countCataloged(catalog) {
  return Object.values(catalog.animals ?? {}).filter((animal) => animal.videos?.length).length;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function titleCase(name) {
  return name
    .split(" ")
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}
