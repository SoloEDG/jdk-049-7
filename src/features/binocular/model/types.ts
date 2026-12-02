// 双眼延迟展台的共享类型
// 场景：同一物理平面上的周期条纹在前后两门之间往复；每只眼通过一扇门观察，
// 可独立设置遮光量。观察只给出无标签的重复纹脊，系统须在全程维持同一实际
// 纹脊、同一组延迟的对应，并排除任一眼被遮挡的匹配。

export type GateSide = "front" | "back";
export type EyeId = "left" | "right";
export type MotionPhase = "outward" | "turn" | "inward";

/** 单只眼的观察条件：门位 + 遮光量(0 全透, 1 全遮) + 相对另一眼的采样延迟(帧) */
export interface EyeChannel {
  gate: GateSide;
  occlusion: number;
  delayFrames: number;
}

export interface BinocularConfig {
  /** 条纹空间周期（世界单位，即相邻纹脊间距） */
  period: number;
  /** 一次往复（前→后→前）的总帧数 */
  cycleFrames: number;
  /** 转向区持续帧数，转向区内逐帧最近纹脊最易偷换身份 */
  turnFrames: number;
  /** 展台上实际生成的纹脊数（真实档案可见每一条） */
  ridgeCount: number;
  /** 两门的世界坐标 x */
  frontGateX: number;
  backGateX: number;
  eyes: Record<EyeId, EyeChannel>;
}

/** 某个延迟值与亮度可行性（只知道整段内符合实际亮度的延迟范围） */
export interface DelayFeasible {
  delay: number;
  /** 该延迟在全程（含两眼）的最低相对亮度，低于阈值即不可行 */
  minBrightness: number;
  feasible: boolean;
}

/** 一帧中一只眼实际看到的一条纹脊（无配对标签） */
export interface VisibleRidge {
  ridgeId: number;
  x: number;
  brightness: number;
}

export interface EyeFrame {
  eye: EyeId;
  visible: VisibleRidge[];
  /** 该帧该眼的整体遮光（1 表示该帧整扇门被遮住，无任何纹脊可见） */
  shuttered: boolean;
  gateX: number;
}

export interface FrameSnapshot {
  frame: number;
  phase: MotionPhase;
  /** 真实平面上每条纹脊的实际位置（档案真值，观察端不可见标签） */
  truth: { ridgeId: number; x: number }[];
  eyes: Record<EyeId, EyeFrame>;
}

/** 一帧上的一条候选对应：同一实际纹脊在两眼中的成对观察 */
export interface Correspondence {
  ridgeId: number;
  left: VisibleRidge;
  right: VisibleRidge;
  /** 双眼视差（左观察位置 − 右观察位置），含延迟带来的表观位移 */
  disparity: number;
  /** 被排除原因；undefined 表示保留 */
  excluded?: "occluded" | "unobserved" | "identity-switch";
}

export interface FrameInterpretation {
  frame: number;
  phase: MotionPhase;
  /** 门位判定（由视差符号决定） */
  side: GateSide;
  /** 维持同一实际纹脊、同一组延迟得到的对应 */
  tracks: Correspondence[];
  /** 与该门位一致的对应数（未被遮挡排除） */
  support: number;
  /** 被排除的对应数（任一眼被挡 / 未观察到） */
  excluded: number;
  /** 最近邻逐帧配对在本帧是否发生了身份偷换（深度翻转的来源） */
  nearestNeighborSwitch: boolean;
}

export interface GateInterpretation {
  side: GateSide;
  /** 可复看的时间段（帧区间，闭区间） */
  reviewRanges: { from: number; to: number }[];
  /** 最长连续支持时长（帧） */
  longestRun: number;
  totalSupportFrames: number;
  /** 代表性可复看位置（帧 -> 世界坐标，取自真实轨迹） */
  reviewPoints: { frame: number; x: number; ridgeId: number }[];
  /** 该解释是否仍在当前遮光量下成立 */
  alive: boolean;
}

export interface PassageRecord {
  side: GateSide;
  from: number;
  to: number;
  durationFrames: number;
  /** 记录时所有仍成立的解释是否一致支持该门位 */
  unanimous: number;
  competing: number;
  /** 记录时刻的遮光量，便于复现 */
  occlusion: Record<EyeId, number>;
  /** 采用的延迟（帧）及其亮度可行性证据 */
  delay: number;
  minBrightness: number;
}

export interface BinocularArchiveEntry {
  id: string;
  recordedAt: number;
  passage: PassageRecord;
  interpretations: GateInterpretation[];
  /** 真实平面轨迹（每帧每纹脊的实际位置，档案可查） */
  truthTrack: { frame: number; ridgeId: number; x: number; phase: MotionPhase }[];
  /** 记录时的双眼证据（仅可见纹脊，无标签配对） */
  evidence: FrameSnapshot[];
  config: BinocularConfig;
}
