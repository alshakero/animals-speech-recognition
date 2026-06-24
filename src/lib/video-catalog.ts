import videoCatalog from "@/data/video-catalog.json";
import { findAnimal, titleCaseAnimal } from "./animals";
import type { PexelsVideo } from "./types";

type CatalogAnimal = {
  name: string;
  label: string;
  category: "animal" | "insect";
  search: string;
  videos: PexelsVideo[];
};

type VideoCatalog = {
  schemaVersion: number;
  generatedAt: string | null;
  source: string;
  stats: {
    total: number;
    animals: number;
    insects: number;
    cataloged: number;
    missing: number;
  };
  animals: Record<string, CatalogAnimal>;
};

const catalog = videoCatalog as VideoCatalog;

export function getCatalogAnimalVideo(animalName: string): {
  video: PexelsVideo | null;
  error?: string;
} {
  const animal = findAnimal(animalName);

  if (!animal) {
    return {
      video: null,
      error: "That animal is not in the dictionary.",
    };
  }

  const videos = catalog.animals[animal.name]?.videos ?? [];

  if (!videos.length) {
    return {
      video: null,
      error: `No catalog video for ${titleCaseAnimal(animal.name)}. Run npm run catalog:build after adding PEXELS_API_KEY.`,
    };
  }

  return {
    video: videos[Math.floor(Math.random() * videos.length)],
  };
}

export const videoCatalogStats = catalog.stats;
