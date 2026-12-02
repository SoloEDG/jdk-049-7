import { useEffect, useRef, useState } from "react";
import { Minus, Pause, Play, Plus, ScanLine } from "lucide-react";
import { clamp, viewport } from "@/shared/space";
import type {
  BinocularConfig,
  FrameInterpretation,
  FrameSnapshot,
} from "../model/types";
import { drawBooth } from "./paint";

interface Props {
  config: BinocularConfig;
  frames: FrameSnapshot[];
  readings: FrameInterpretation[];
  frame: number;
  playing: boolean;
  showTruth: boolean;
  hideTruthToggle?: boolean;
  onFrame: (frame: number) => void;
  onTogglePlay: () => void;
  onToggleTruth: () => void;
}

export function BoothStage({
  config,
  frames,
  readings,
  frame,
  playing,
  showTruth,
  hideTruthToggle,
  onFrame,
  onTogglePlay,
  onToggleTruth,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 960, height: 600 });
  const [zoom, setZoom] = useState(1);
  const view = viewport(size.width, size.height, zoom);
  const readingByFrame = useRef(new Map<number, FrameInterpretation>());
  readingByFrame.current = new Map(readings.map((r) => [r.frame, r]));

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    const snap = frames.find((f) => f.frame === frame) ?? frames[0];
    if (!snap) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    node.width = Math.max(1, Math.round(size.width * dpr));
    node.height = Math.max(1, Math.round(size.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#242a24";
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);
    drawBooth(ctx, config, snap, readingByFrame.current.get(snap.frame), showTruth);
  }, [size, view.x, view.y, view.scale, config, frames, frame, showTruth]);

  const maxFrame = frames.length ? frames[frames.length - 1].frame : 0;
  const minFrame = frames.length ? frames[0].frame : 0;

  return (
    <section className="stage binocular-stage" aria-label="双眼延迟展台">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="双眼延迟与周期条纹往复画布"
      />
      <div className="stage-label">
        <ScanLine size={16} />
        <span>双眼延迟展台 / 两门往复</span>
      </div>
      <div className="zoom-control" aria-label="画面缩放">
        <button
          onClick={() => setZoom(clamp(zoom - 0.25, 1, 2))}
          disabled={zoom <= 1}
          aria-label="缩小"
          title="缩小"
        >
          <Minus size={17} />
        </button>
        <output>{Math.round(zoom * 100)}%</output>
        <button
          onClick={() => setZoom(clamp(zoom + 0.25, 1, 2))}
          disabled={zoom >= 2}
          aria-label="放大"
          title="放大"
        >
          <Plus size={17} />
        </button>
      </div>
      <div className="booth-timeline">
        <button
          type="button"
          className="play-button"
          onClick={onTogglePlay}
          aria-label={playing ? "暂停" : "播放"}
          title={playing ? "暂停" : "播放"}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <input
          type="range"
          min={minFrame}
          max={maxFrame}
          value={frame}
          onChange={(e) => onFrame(Number(e.currentTarget.value))}
          aria-label="时间轴（帧）"
        />
        <output>
          {frame} / {maxFrame}
        </output>
        {!hideTruthToggle && (
          <button
            type="button"
            className="truth-toggle"
            aria-pressed={showTruth}
            onClick={onToggleTruth}
          >
            {showTruth ? "隐藏真实编号" : "显示真实编号"}
          </button>
        )}
      </div>
    </section>
  );
}
