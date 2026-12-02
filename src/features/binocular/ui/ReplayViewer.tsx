import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { BinocularArchiveEntry } from "../model/types";
import { buildTracks, interpret } from "../model/engine";
import { BoothStage } from "./BoothStage";

export function ReplayViewer({ entry }: { entry: BinocularArchiveEntry }) {
  const [frame, setFrame] = useState(entry.evidence[0]?.frame ?? 0);
  const [playing, setPlaying] = useState(false);
  const config = entry.config;
  const frames = useMemo(() => entry.evidence, [entry]);
  const readings = useMemo(() => buildTracks(config, frames), [config, frames]);
  const interpretations = useMemo(
    () => interpret(config, readings, frames),
    [config, readings, frames],
  );
  const first = frames[0]?.frame ?? 0;
  const last = frames[frames.length - 1]?.frame ?? 0;

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setFrame((prev) => (prev >= last ? first : prev + 1));
    }, 90);
    return () => window.clearInterval(id);
  }, [playing, first, last]);

  return (
    <div className="replay-viewer">
      <header className="replay-head">
        <h3>
          档案复看 · {entry.passage.side === "front" ? "前门通过" : "后门通过"}
        </h3>
        <p>
          记录于 {new Date(entry.recordedAt).toLocaleString()} · 帧{" "}
          {entry.passage.from}–{entry.passage.to} · 延迟差{" "}
          {entry.passage.delay}f · 最低亮度{" "}
          {Math.round(entry.passage.minBrightness * 100)}%
        </p>
      </header>
      <BoothStage
        config={config}
        frames={frames}
        readings={readings}
        frame={frame}
        playing={playing}
        showTruth
        hideTruthToggle
        onFrame={setFrame}
        onTogglePlay={() => setPlaying((p) => !p)}
        onToggleTruth={() => undefined}
      />
      <div className="replay-meta">
        {interpretations.map((item) => (
          <div
            key={item.side}
            className={`interp-card ${item.alive ? "alive" : "dead"}`}
          >
            <header>
              <strong>{item.side === "front" ? "前门" : "后门"}</strong>
              <span>{item.alive ? "当时成立" : "当时已排除"}</span>
            </header>
            <p>
              支持帧 {item.totalSupportFrames} · 最长连续 {item.longestRun}
            </p>
            <ul className="review-points">
              {item.reviewPoints.map((point) => (
                <li key={point.frame}>
                  帧 {point.frame} · 纹脊 #{point.ridgeId} · x=
                  {Math.round(point.x)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="hint">
        复看使用存档时的遮光量与延迟重建：亮纹为当时双眼实际可见证据，绿色车道为档案保存的真实平面轨迹与纹脊编号。
      </p>
      <button
        type="button"
        className="play-button replay-play"
        onClick={() => setPlaying((p) => !p)}
      >
        {playing ? <Pause size={15} /> : <Play size={15} />}
        {playing ? "暂停复看" : "播放复看"}
      </button>
    </div>
  );
}
