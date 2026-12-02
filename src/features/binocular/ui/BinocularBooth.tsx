import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import type { BinocularArchiveEntry } from "../model/types";
import { useBinocularBooth } from "../model/useBinocularBooth";
import { BoothStage } from "./BoothStage";
import { EyeControls } from "./EyeControls";
import {
  BoothArchive,
  InterpretationPanel,
  SegmentControls,
} from "./Panels";
import { ReplayViewer } from "./ReplayViewer";

export function BinocularBooth({
  onSavedChange,
}: {
  onSavedChange?: (saved: boolean) => void;
}) {
  const booth = useBinocularBooth();
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [showTruth, setShowTruth] = useState(true);
  const [replay, setReplay] = useState<BinocularArchiveEntry | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    onSavedChange?.(booth.saved);
  }, [booth.saved, onSavedChange]);

  const firstFrame = booth.windowFrames[0]?.frame ?? 0;
  const lastFrame = booth.windowFrames[booth.windowFrames.length - 1]?.frame ?? 0;

  useEffect(() => {
    setFrame((prev) =>
      prev < firstFrame || prev > lastFrame ? firstFrame : prev,
    );
  }, [firstFrame, lastFrame]);

  useEffect(() => {
    if (!playing) return;
    timer.current = window.setInterval(() => {
      setFrame((prev) => (prev >= lastFrame ? firstFrame : prev + 1));
    }, 90);
    return () => {
      if (timer.current !== null) window.clearInterval(timer.current);
    };
  }, [playing, firstFrame, lastFrame]);

  const switchCount = useMemo(
    () => booth.readings.filter((r) => r.nearestNeighborSwitch).length,
    [booth.readings],
  );
  const excludedCount = useMemo(
    () => booth.readings.reduce((sum, r) => sum + r.excluded, 0),
    [booth.readings],
  );

  return (
    <div className="binocular-page">
      <section className="work">
        <header className="room-title">
          <div>
            <p>特别展台 B-04 · 双眼延迟</p>
            <h2>两门往复 · 纹脊身份与深度翻转</h2>
          </div>
          <span className="material">
            周期 {booth.config.period} · 周期 {booth.config.cycleFrames}f/往复
          </span>
        </header>
        <BoothStage
          config={booth.config}
          frames={booth.windowFrames}
          readings={booth.readings}
          frame={frame}
          playing={playing}
          showTruth={showTruth}
          onFrame={setFrame}
          onTogglePlay={() => setPlaying((p) => !p)}
          onToggleTruth={() => setShowTruth((v) => !v)}
        />
        <footer className="stage-footer booth-footer">
          <span>
            <i className={booth.verdict ? "ready-dot" : ""} />
            {booth.verdict
              ? `判定就绪：${booth.verdict.side === "front" ? "前门" : "后门"}通过`
              : "判定未达成：门位解释尚有分歧"}
          </span>
          <span className="booth-stats">
            转向区身份偷换帧 {switchCount} · 被挡排除匹配 {excludedCount} ·{" "}
            {booth.saved ? "本地已保存" : "保存失败"}
          </span>
        </footer>
      </section>
      <aside className="instrument">
        <EyeControls
          config={booth.config}
          eyes={booth.EYES}
          delayTable={booth.delayTable}
          onGate={booth.setGate}
          onOcclusion={booth.setOcclusion}
          onDelay={booth.setDelay}
          onReset={booth.resetBooth}
        />
        <SegmentControls
          config={booth.config}
          window={booth.window}
          onPreset={booth.selectSegment}
        />
        <InterpretationPanel
          interpretations={booth.interpretations}
          verdict={booth.verdict}
          onRecord={booth.recordPassage}
        />
        <BoothArchive archive={booth.archive} onReplay={setReplay} />
      </aside>
      {replay && (
        <div className="replay-backdrop" role="dialog" aria-modal="true">
          <div className="replay-modal">
            <button
              type="button"
              className="icon-button replay-close"
              onClick={() => setReplay(null)}
              aria-label="关闭复看"
            >
              <X size={17} />
            </button>
            <ReplayViewer entry={replay} />
          </div>
        </div>
      )}
    </div>
  );
}
