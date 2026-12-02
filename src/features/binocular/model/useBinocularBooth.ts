import { useEffect, useMemo, useState } from "react";
import type {
  BinocularArchiveEntry,
  BinocularConfig,
  EyeId,
  GateSide,
} from "../model/types";
import {
  buildArchiveEntry,
  buildTracks,
  currentDelayFeasible,
  DEFAULT_CONFIG,
  interpret,
  judgePassage,
  segmentSnapshots,
} from "../model/engine";
import { appendEntry, loadBooth, saveBooth } from "../lib/storage";

const EYES: EyeId[] = ["left", "right"];

export function useBinocularBooth() {
  const initial = useMemo(() => loadBooth(DEFAULT_CONFIG), []);
  const [config, setConfig] = useState<BinocularConfig>(initial.config);
  const [window, setWindow] = useState(initial.window);
  const [archive, setArchive] = useState<BinocularArchiveEntry[]>(
    initial.archive,
  );
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    setSaved(saveBooth({ config, window, archive }));
  }, [config, window, archive]);

  const allFrames = useMemo(() => segmentSnapshots(config), [config]);
  const windowFrames = useMemo(
    () => allFrames.filter((f) => f.frame >= window.from && f.frame <= window.to),
    [allFrames, window],
  );
  const readings = useMemo(
    () => buildTracks(config, windowFrames),
    [config, windowFrames],
  );
  const interpretations = useMemo(
    () => interpret(config, readings, windowFrames),
    [config, readings, windowFrames],
  );
  const delayTable = useMemo(() => currentDelayFeasible(config), [config]);
  const verdict = useMemo(
    () => judgePassage(config, interpretations, delayTable),
    [config, interpretations, delayTable],
  );

  function patchEye(eye: EyeId, patch: Partial<BinocularConfig["eyes"][EyeId]>) {
    setConfig((prev) => ({
      ...prev,
      eyes: { ...prev.eyes, [eye]: { ...prev.eyes[eye], ...patch } },
    }));
  }
  function setGate(eye: EyeId, gate: GateSide) {
    patchEye(eye, { gate });
  }
  function setOcclusion(eye: EyeId, occlusion: number) {
    patchEye(eye, { occlusion });
  }
  function setDelay(eye: EyeId, delayFrames: number) {
    patchEye(eye, { delayFrames });
  }
  function selectSegment(preset: "full" | "outward" | "inward") {
    const last = config.cycleFrames - 1;
    const half = config.cycleFrames / 2;
    const margin = Math.round(config.turnFrames / 2) + 6;
    if (preset === "full") setWindow({ from: 0, to: last });
    if (preset === "outward") setWindow({ from: margin, to: half - margin });
    if (preset === "inward") setWindow({ from: half + margin, to: last - margin });
  }
  function resetBooth() {
    setConfig(DEFAULT_CONFIG);
    setWindow({ from: 0, to: DEFAULT_CONFIG.cycleFrames - 1 });
  }
  function recordPassage() {
    if (!verdict) return;
    const entry = buildArchiveEntry(
      config,
      interpretations,
      windowFrames,
      verdict,
    );
    setArchive((prev) => appendEntry(prev, entry));
  }

  return {
    config,
    EYES,
    window,
    allFrames,
    windowFrames,
    readings,
    interpretations,
    delayTable,
    verdict,
    archive,
    saved,
    setGate,
    setOcclusion,
    setDelay,
    selectSegment,
    setWindow,
    resetBooth,
    recordPassage,
  };
}
