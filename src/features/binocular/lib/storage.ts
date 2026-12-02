import type { BinocularArchiveEntry, BinocularConfig } from "../model/types";
import { capArchive } from "../model/engine";

const key = "jdk-049-binocular-booth-v1";

interface BoothSave {
  config: BinocularConfig;
  window: { from: number; to: number };
  archive: BinocularArchiveEntry[];
}

export function loadBooth(fallback: BinocularConfig): BoothSave {
  const base: BoothSave = {
    config: fallback,
    window: { from: 0, to: fallback.cycleFrames - 1 },
    archive: [],
  };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return base;
    const data = JSON.parse(raw) as Partial<BoothSave>;
    if (!data.config || !data.config.eyes || !Array.isArray(data.archive))
      return base;
    return {
      config: data.config as BinocularConfig,
      window: data.window ?? base.window,
      archive: data.archive,
    };
  } catch {
    return base;
  }
}

export function saveBooth(state: BoothSave) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function appendEntry(
  archive: BinocularArchiveEntry[],
  entry: BinocularArchiveEntry,
) {
  return capArchive([...archive, entry]);
}
