import { Archive as ArchiveIcon, BookMarked, GitCompareArrows, ShieldQuestion } from "lucide-react";
import type {
  BinocularArchiveEntry,
  BinocularConfig,
  GateInterpretation,
  PassageRecord,
} from "../model/types";
import { MIN_PASSAGE_DURATION } from "../model/engine";

interface SegmentProps {
  config: BinocularConfig;
  window: { from: number; to: number };
  onPreset: (preset: "full" | "outward" | "inward") => void;
}

export function SegmentControls({ config, window, onPreset }: SegmentProps) {
  const presets = [
    { id: "full", label: "整段往复" },
    { id: "outward", label: "仅正向段" },
    { id: "inward", label: "仅回程段" },
  ] as const;
  return (
    <section className="control-section">
      <div className="section-heading">
        <h2>
          <GitCompareArrows size={17} /> 分析时段
        </h2>
        <span>
          帧 {window.from}–{window.to} / {config.cycleFrames - 1}
        </span>
      </div>
      <div className="segmented">
        {presets.map((p) => (
          <button key={p.id} type="button" onClick={() => onPreset(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      <p className="hint">
        保身份对应贯穿所选时段的同一实际纹脊与同一组延迟；任一眼被挡的匹配一律排除。
      </p>
    </section>
  );
}

interface InterpProps {
  interpretations: GateInterpretation[];
  verdict: PassageRecord | null;
  onRecord: () => void;
}

export function InterpretationPanel({
  interpretations,
  verdict,
  onRecord,
}: InterpProps) {
  return (
    <section className="control-section">
      <div className="section-heading">
        <h2>
          <ShieldQuestion size={17} /> 门位解释
        </h2>
        <span>需持续 ≥ {MIN_PASSAGE_DURATION} 帧</span>
      </div>
      <div className="interp-list">
        {interpretations.map((item) => (
          <article
            key={item.side}
            className={`interp-card ${item.alive ? "alive" : "dead"}`}
          >
            <header>
              <strong>{item.side === "front" ? "前门通过" : "后门通过"}</strong>
              <span>{item.alive ? "仍成立" : "已排除"}</span>
            </header>
            <p>
              支持帧 {item.totalSupportFrames} · 最长连续 {item.longestRun} 帧
            </p>
            {item.reviewRanges.length > 0 && (
              <ul className="review-ranges">
                {item.reviewRanges.slice(0, 3).map((range, i) => (
                  <li key={i}>
                    可复看 帧 {range.from}–{range.to}
                  </li>
                ))}
              </ul>
            )}
            {item.reviewPoints.length > 0 && (
              <ul className="review-points">
                {item.reviewPoints.map((point) => (
                  <li key={point.frame}>
                    帧 {point.frame} · 纹脊 #{point.ridgeId} · 世界 x=
                    {Math.round(point.x)}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
      <div className="verdict">
        {verdict ? (
          <>
            <p className="verdict-ok">
              所有仍成立解释一致支持
              <strong>{verdict.side === "front" ? "前门" : "后门"}</strong>
              ，连续 {verdict.durationFrames} 帧，可记录通过。
            </p>
            <button type="button" className="scan-button" onClick={onRecord}>
              <BookMarked size={16} /> 记录通过并存档
            </button>
          </>
        ) : (
          <p className="verdict-pending">
            两种门位解释仍有分歧（或连续时长不足），不记录通过。可调整遮光量后重新观察。
          </p>
        )}
      </div>
    </section>
  );
}

export function BoothArchive({
  archive,
  onReplay,
}: {
  archive: BinocularArchiveEntry[];
  onReplay: (entry: BinocularArchiveEntry) => void;
}) {
  return (
    <section className="control-section booth-archive">
      <div className="section-heading">
        <h2>
          <ArchiveIcon size={17} /> 通过档案
        </h2>
        <span>{archive.length} 条</span>
      </div>
      {archive.length === 0 ? (
        <p className="hint">尚无通过记录。档案含真实平面轨迹与当时双眼证据。</p>
      ) : (
        <ul>
          {archive
            .slice()
            .reverse()
            .map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="archive-row"
                  onClick={() => onReplay(entry)}
                >
                  <strong>
                    {entry.passage.side === "front" ? "前门通过" : "后门通过"}
                  </strong>
                  <small>
                    帧 {entry.passage.from}–{entry.passage.to} · 延迟{" "}
                    {entry.passage.delay}f · 遮光 左
                    {Math.round(entry.passage.occlusion.left * 100)}% / 右
                    {Math.round(entry.passage.occlusion.right * 100)}%
                  </small>
                </button>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
