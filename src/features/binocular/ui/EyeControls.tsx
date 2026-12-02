import { Eye, RotateCcw } from "lucide-react";
import type {
  BinocularConfig,
  DelayFeasible,
  EyeId,
  GateSide,
} from "../model/types";
import { BRIGHTNESS_FLOOR, MAX_SCAN_DELAY } from "../model/engine";

interface Props {
  config: BinocularConfig;
  eyes: EyeId[];
  delayTable: (DelayFeasible & { eye: EyeId })[];
  onGate: (eye: EyeId, gate: GateSide) => void;
  onOcclusion: (eye: EyeId, value: number) => void;
  onDelay: (eye: EyeId, value: number) => void;
  onReset: () => void;
}

const EYE_NAME: Record<EyeId, string> = { left: "左眼", right: "右眼" };

export function EyeControls({
  config,
  eyes,
  delayTable,
  onGate,
  onOcclusion,
  onDelay,
  onReset,
}: Props) {
  return (
    <section className="control-section">
      <div className="section-heading">
        <h2>
          <Eye size={17} /> 双眼通道
        </h2>
        <button
          type="button"
          className="icon-button"
          onClick={onReset}
          title="复位展台"
          aria-label="复位展台"
        >
          <RotateCcw size={16} />
        </button>
      </div>
      {eyes.map((eye) => {
        const channel = config.eyes[eye];
        const rows = delayTable.find((r) => r.eye === eye);
        const feasible = rows?.feasible ?? false;
        return (
          <div className="eye-card" key={eye}>
            <header>
              <strong>{EYE_NAME[eye]}</strong>
              <div className="segmented gate-segment">
                {(["front", "back"] as GateSide[]).map((gate) => (
                  <button
                    key={gate}
                    type="button"
                    aria-pressed={channel.gate === gate}
                    onClick={() => onGate(eye, gate)}
                  >
                    {gate === "front" ? "前门" : "后门"}
                  </button>
                ))}
              </div>
            </header>
            <label className="range-row">
              <span>遮光量</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(channel.occlusion * 100)}
                onChange={(e) =>
                  onOcclusion(eye, Number(e.currentTarget.value) / 100)
                }
                aria-label={`${EYE_NAME[eye]}遮光量`}
              />
              <output>{Math.round(channel.occlusion * 100)}%</output>
            </label>
            <label className="range-row">
              <span>延迟</span>
              <input
                type="range"
                min={0}
                max={MAX_SCAN_DELAY}
                value={channel.delayFrames}
                onChange={(e) => onDelay(eye, Number(e.currentTarget.value))}
                aria-label={`${EYE_NAME[eye]}采样延迟`}
              />
              <output>{channel.delayFrames}f</output>
            </label>
            <p className={feasible ? "delay-ok" : "delay-bad"}>
              当前延迟整段最低亮度{" "}
              {((rows?.minBrightness ?? 0) * 100).toFixed(0)}% · 门槛{" "}
              {BRIGHTNESS_FLOOR * 100}% ·{" "}
              {feasible ? "在可行范围内" : "低于实际亮度，排除"}
            </p>
            <DelayStrip rows={delayTable.filter((r) => r.eye === eye)} />
          </div>
        );
      })}
    </section>
  );
}

function DelayStrip({ rows }: { rows: DelayFeasible[] }) {
  return (
    <div className="delay-strip" title="整段内符合实际亮度的延迟范围（只知范围，不知确切延迟）">
      {rows.map((row) => (
        <i
          key={row.delay}
          className={row.feasible ? "feasible" : "dimmed"}
          style={{ opacity: 0.25 + row.minBrightness * 0.75 }}
        />
      ))}
    </div>
  );
}
