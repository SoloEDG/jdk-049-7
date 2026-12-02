// 双眼延迟展台核心引擎（纯函数，无 DOM/React 依赖）
//
// 几何约定：
// - 同一物理平面上的周期纹脊整体做三角波往复，从前门移动到后门再返回。
// - 每只眼按各自的采样延迟观察过去时刻的平面，并受各自遮光量衰减。
// - 观察端只拿到无标签的纹脊位置；真实纹脊编号只存在于档案真值中。
// - 视差符号 -> 表观门位：disparity >= 0 判为前门，<0 判为后门。
//   速度在转向处反号，延迟差带来的视差随之反号，这是深度翻转的物理来源。
import type {
  BinocularArchiveEntry,
  BinocularConfig,
  Correspondence,
  DelayFeasible,
  EyeId,
  FrameInterpretation,
  FrameSnapshot,
  GateInterpretation,
  GateSide,
  MotionPhase,
  PassageRecord,
  VisibleRidge,
} from "./types";

export const BRIGHTNESS_FLOOR = 0.25;
export const MAX_SCAN_DELAY = 30;
export const MIN_PASSAGE_DURATION = 12;
export const APERTURE_HALF_WIDTH = 96;
const BRIGHT_SLOW = 92;
const BRIGHT_FAST = 17;
const MAX_ARCHIVE_ENTRIES = 8;

export const DEFAULT_CONFIG: BinocularConfig = {
  period: 24,
  cycleFrames: 120,
  turnFrames: 16,
  ridgeCount: 12,
  frontGateX: 300,
  backGateX: 660,
  eyes: {
    left: { gate: "front", occlusion: 0.12, delayFrames: 2 },
    right: { gate: "back", occlusion: 0.12, delayFrames: 22 },
  },
};

const EYES: EyeId[] = ["left", "right"];

export function mod(value: number, base: number) {
  return ((value % base) + base) % base;
}

/** 往复行程（世界单位）：前门到后门的距离 */
export function travelAmplitude(config: BinocularConfig) {
  return config.backGateX - config.frontGateX;
}

/** 整体平移量 s(t)：0 在前门，amplitude 在后门，三角波 */
export function shuttleOffset(config: BinocularConfig, frame: number) {
  const u = mod(frame, config.cycleFrames) / config.cycleFrames;
  const amplitude = travelAmplitude(config);
  return u <= 0.5 ? 2 * amplitude * u : 2 * amplitude * (1 - u);
}

/** 有符号速度（世界单位/帧），转向瞬间取 0 */
export function shuttleVelocity(config: BinocularConfig, frame: number) {
  const u = mod(frame, config.cycleFrames) / config.cycleFrames;
  const speed = (2 * travelAmplitude(config)) / config.cycleFrames;
  if (Math.abs(u - 0.5) < 0.5 / config.cycleFrames) return 0;
  return u < 0.5 ? speed : -speed;
}

export function motionPhase(config: BinocularConfig, frame: number): MotionPhase {
  const u = mod(frame, config.cycleFrames) / config.cycleFrames;
  const half = config.turnFrames / 2 / config.cycleFrames;
  const nearBack = Math.abs(u - 0.5) <= half;
  const nearFront = u <= half || u >= 1 - half;
  if (nearBack || nearFront) return "turn";
  return u < 0.5 ? "outward" : "inward";
}

/** 纹脊 j 在给定时刻的真实平面位置 */
export function ridgePosition(
  config: BinocularConfig,
  ridgeId: number,
  frame: number,
) {
  const first = config.frontGateX - 120;
  return first + ridgeId * config.period + shuttleOffset(config, frame);
}

/**
 * 光源实际亮度（慢变包络 + 快变脉动）。
 * 延迟采样会落在不同亮度上，因此整段内只有一部分延迟符合亮度门槛 ——
 * 观察者只知道这个可行延迟范围，不知道确切延迟。
 */
export function sourceBrightness(frame: number) {
  const envelope = 0.5 + 0.5 * Math.cos((2 * Math.PI * frame) / BRIGHT_SLOW);
  const ripple = 0.5 + 0.5 * Math.cos((2 * Math.PI * frame) / BRIGHT_FAST);
  return Math.min(1, Math.max(0.03, 0.28 + 0.5 * envelope + 0.22 * ripple));
}

/** 某只眼在某帧观察某过去时刻纹脊时的实际亮度（含遮光量） */
export function observedBrightness(
  config: BinocularConfig,
  eye: EyeId,
  sampledFrame: number,
) {
  return sourceBrightness(sampledFrame) * (1 - config.eyes[eye].occlusion);
}

function insideAperture(config: BinocularConfig, x: number) {
  return (
    Math.abs(x - config.frontGateX) <= APERTURE_HALF_WIDTH ||
    Math.abs(x - config.backGateX) <= APERTURE_HALF_WIDTH
  );
}

function nearestGate(config: BinocularConfig, x: number): GateSide {
  return Math.abs(x - config.frontGateX) <= Math.abs(x - config.backGateX)
    ? "front"
    : "back";
}

/**
 * 整段内符合实际亮度的延迟范围：
 * 只知道一个延迟区间，而不是确切延迟。遮光量越大，可行区间越窄，直至为空。
 */
export function feasibleDelayRange(
  config: BinocularConfig,
  eye: EyeId,
): DelayFeasible[] {
  const out: DelayFeasible[] = [];
  for (let delay = 0; delay <= MAX_SCAN_DELAY; delay++) {
    let minBrightness = 1;
    for (let t = 0; t < config.cycleFrames; t++) {
      minBrightness = Math.min(
        minBrightness,
        observedBrightness(config, eye, t - delay),
      );
    }
    out.push({
      delay,
      minBrightness,
      feasible: minBrightness >= BRIGHTNESS_FLOOR,
    });
  }
  return out;
}

export function currentDelayFeasible(config: BinocularConfig) {
  return EYES.map((eye) => {
    const table = feasibleDelayRange(config, eye);
    const row = table[config.eyes[eye].delayFrames];
    return { eye, ...row };
  });
}

function observeEye(
  config: BinocularConfig,
  eye: EyeId,
  frame: number,
): FrameSnapshot["eyes"][EyeId] {
  const channel = config.eyes[eye];
  const gateX = channel.gate === "front" ? config.frontGateX : config.backGateX;
  if (channel.occlusion >= 0.999) {
    return { eye, visible: [], shuttered: true, gateX };
  }
  const sampledFrame = frame - channel.delayFrames;
  const visible: VisibleRidge[] = [];
  for (let ridgeId = 0; ridgeId < config.ridgeCount; ridgeId++) {
    const x = ridgePosition(config, ridgeId, sampledFrame);
    if (!insideAperture(config, x)) continue;
    const brightness = observedBrightness(config, eye, sampledFrame);
    if (brightness < BRIGHTNESS_FLOOR) continue;
    visible.push({ ridgeId, x, brightness });
  }
  return { eye, visible, shuttered: false, gateX };
}

/** 构造一帧的双眼证据快照（观察端视角，无配对标签）与真实轨迹 */
export function snapshot(config: BinocularConfig, frame: number): FrameSnapshot {
  const truth = Array.from({ length: config.ridgeCount }, (_, ridgeId) => ({
    ridgeId,
    x: ridgePosition(config, ridgeId, frame),
  }));
  return {
    frame,
    phase: motionPhase(config, frame),
    truth,
    eyes: {
      left: observeEye(config, "left", frame),
      right: observeEye(config, "right", frame),
    },
  };
}

export function segmentSnapshots(config: BinocularConfig): FrameSnapshot[] {
  return Array.from({ length: config.cycleFrames }, (_, frame) =>
    snapshot(config, frame),
  );
}

function sideFromDisparity(disparity: number): GateSide {
  return disparity >= 0 ? "front" : "back";
}

/**
 * 保身份对应：对每条实际纹脊、每个帧，使用同一组延迟分别取两眼观察。
 * 任一眼未观察到（遮光 / 低于亮度门槛 / 不在门孔）即排除该帧匹配，
 * 绝不在重复纹脊之间改挂另一条纹脊。
 */
export function buildTracks(
  config: BinocularConfig,
  frames: FrameSnapshot[],
): FrameInterpretation[] {
  return frames.map((frame) => {
    const tracks: Correspondence[] = [];
    for (let ridgeId = 0; ridgeId < config.ridgeCount; ridgeId++) {
      const left = frame.eyes.left.visible.find((r) => r.ridgeId === ridgeId);
      const right = frame.eyes.right.visible.find(
        (r) => r.ridgeId === ridgeId,
      );
      if (!left || !right) {
        if (frame.eyes.left.shuttered || frame.eyes.right.shuttered) {
          tracks.push({
            ridgeId,
            left: left ?? { ridgeId, x: NaN, brightness: 0 },
            right: right ?? { ridgeId, x: NaN, brightness: 0 },
            disparity: NaN,
            excluded: "occluded",
          });
        }
        continue;
      }
      const disparity = left.x - right.x;
      tracks.push({ ridgeId, left, right, disparity });
    }
    const surviving = tracks.filter((t) => !t.excluded);
    // 门位由该帧所有保身份视差的平均符号决定，比逐纹脊多数票更抗边缘噪声：
    // 速度在整帧内同号，真实视差应一致反号，零星异号纹脊不足以翻转门位。
    const meanDisparity = surviving.length
      ? surviving.reduce((sum, t) => sum + t.disparity, 0) / surviving.length
      : 0;
    const side: GateSide = surviving.length ? sideFromDisparity(meanDisparity) : "front";
    return {
      frame: frame.frame,
      phase: frame.phase,
      side: surviving.length ? side : "front",
      tracks,
      support: surviving.length,
      excluded: tracks.length - surviving.length,
      nearestNeighborSwitch: nearestNeighborSwitch(frame),
    };
  });
}

/**
 * 逐帧最近邻配对（错误基线）：仅按位置就近把左眼纹脊配给右眼纹脊。
 * 只有当真实同号纹脊在双眼都可见、却被另一条更近的异号纹脊截胡时才算偷换。
 * 匀速段视差远小于半周期，最近邻不会错；只有转向附近视差越过半周期临界点，
 * 才会把身份改挂到相邻纹脊上 —— 这正是深度翻转的制造机制。
 */
export function nearestNeighborSwitch(frame: FrameSnapshot): boolean {
  if (frame.phase !== "turn") return false;
  const left = frame.eyes.left.visible;
  const right = frame.eyes.right.visible;
  if (!left.length || !right.length) return false;
  for (const l of left) {
    const trueMatch = right.find((r) => r.ridgeId === l.ridgeId);
    if (!trueMatch) continue;
    const closerRival = right.some(
      (r) => r.ridgeId !== l.ridgeId && Math.abs(l.x - r.x) < Math.abs(l.x - trueMatch.x),
    );
    if (closerRival) return true;
  }
  return false;
}

/** 转向帧上两眼相对门柱的方位（用于展示「看到门柱不同侧」） */
export function doorpostSides(config: BinocularConfig, frame: FrameSnapshot) {
  const trueX = frame.truth[Math.floor(config.ridgeCount / 2)]?.x ?? 0;
  const gateX =
    nearestGate(config, trueX) === "front"
      ? config.frontGateX
      : config.backGateX;
  const sideOf = (eye: EyeId) => {
    const ridge = frame.eyes[eye].visible.find(
      (r) => r.ridgeId === Math.floor(config.ridgeCount / 2),
    );
    if (!ridge) return frame.eyes[eye].shuttered ? "shuttered" : "unseen";
    return ridge.x < gateX ? "before-post" : "after-post";
  };
  return {
    gate: nearestGate(config, trueX),
    gateX,
    left: sideOf("left"),
    right: sideOf("right"),
  };
}

function mergeRuns(frames: number[]) {
  const ranges: { from: number; to: number }[] = [];
  for (const frame of frames) {
    const last = ranges[ranges.length - 1];
    if (last && frame - last.to <= 2) last.to = frame;
    else ranges.push({ from: frame, to: frame });
  }
  return ranges;
}

/** 聚合两种门位解释各自的可复看时间与位置 */
export function interpret(
  _config: BinocularConfig,
  readings: FrameInterpretation[],
  frames: FrameSnapshot[],
): GateInterpretation[] {
  const readingByFrame = new Map(readings.map((r) => [r.frame, r]));
  const snapByFrame = new Map(frames.map((f) => [f.frame, f]));
  return (["front", "back"] as GateSide[]).map((side) => {
    const supported = readings.filter((r) => r.support > 0 && r.side === side);
    const supportFrames = supported.map((r) => r.frame);
    const ranges = mergeRuns(supportFrames);
    const longestRun = ranges.reduce(
      (max, range) => Math.max(max, range.to - range.from + 1),
      0,
    );
    const reviewPoints = ranges.slice(0, 4).map((range) => {
      const frame = Math.round((range.from + range.to) / 2);
      const snap = snapByFrame.get(frame);
      const track = readingByFrame.get(frame)?.tracks.find((t) => !t.excluded);
      const ridgeId = track ? track.ridgeId : 0;
      return {
        frame,
        ridgeId,
        x: snap?.truth.find((t) => t.ridgeId === ridgeId)?.x ?? 0,
      };
    });
    return {
      side,
      reviewRanges: ranges,
      longestRun,
      totalSupportFrames: supportFrames.length,
      reviewPoints,
      alive: supportFrames.length > 0,
    };
  });
}

/**
 * 通过判定：只有所有仍成立的解释都支持同一门位，
 * 且该门位最长连续支持达到时长门槛，才记录通过。
 */
export function judgePassage(
  config: BinocularConfig,
  interpretations: GateInterpretation[],
  delayTable: ReturnType<typeof currentDelayFeasible>,
): PassageRecord | null {
  const alive = interpretations.filter((i) => i.alive);
  if (alive.length !== 1) return null;
  const winner = alive[0];
  if (winner.longestRun < MIN_PASSAGE_DURATION) return null;
  const weakest = delayTable.reduce((min, row) =>
    row.minBrightness < min.minBrightness ? row : min,
  );
  const range = winner.reviewRanges.reduce(
    (best, r) =>
      r.to - r.from > best.to - best.from ? r : best,
    winner.reviewRanges[0],
  );
  return {
    side: winner.side,
    from: range.from,
    to: range.to,
    durationFrames: range.to - range.from + 1,
    unanimous: alive.length,
    competing: interpretations.filter((i) => i.alive).length - 1,
    occlusion: {
      left: config.eyes.left.occlusion,
      right: config.eyes.right.occlusion,
    },
    delay: config.eyes.right.delayFrames - config.eyes.left.delayFrames,
    minBrightness: weakest.minBrightness,
  };
}

export function buildArchiveEntry(
  config: BinocularConfig,
  interpretations: GateInterpretation[],
  frames: FrameSnapshot[],
  passage: PassageRecord,
): BinocularArchiveEntry {
  return {
    id: `bin-${Date.now()}-${Math.floor(Math.random() * 1e4)}`,
    recordedAt: Date.now(),
    passage,
    interpretations,
    truthTrack: frames.flatMap((f) =>
      f.truth.map((t) => ({ frame: f.frame, ridgeId: t.ridgeId, x: t.x, phase: f.phase })),
    ),
    evidence: frames.map((f) => ({
      frame: f.frame,
      phase: f.phase,
      truth: f.truth,
      eyes: f.eyes,
    })),
    config: structuredClone(config),
  };
}

export function capArchive(entries: BinocularArchiveEntry[]) {
  return entries.slice(-MAX_ARCHIVE_ENTRIES);
}
