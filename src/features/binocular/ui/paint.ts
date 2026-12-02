// 双眼延迟展台画布：世界坐标 960x600，与主观察台同一投影约定
import { WORLD } from "@/shared/space";
import type {
  BinocularConfig,
  FrameInterpretation,
  FrameSnapshot,
} from "../model/types";
import {
  APERTURE_HALF_WIDTH,
  doorpostSides,
} from "../model/engine";

const LANE = { left: 130, right: 300, truth: 470 };
const RIDGE_HALF = 52;

function laneY(eye: "left" | "right" | "truth") {
  return LANE[eye];
}

export function drawBooth(
  ctx: CanvasRenderingContext2D,
  config: BinocularConfig,
  snap: FrameSnapshot,
  reading: FrameInterpretation | undefined,
  showTruth: boolean,
) {
  ctx.fillStyle = "#242a24";
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.strokeStyle = "#394438";
  ctx.lineWidth = 1;
  for (let x = 0; x < WORLD.width; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD.height);
    ctx.stroke();
  }
  for (let y = 0; y < WORLD.height; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD.width, y);
    ctx.stroke();
  }

  drawGate(ctx, config, config.frontGateX, "前门", "#e7ff96");
  drawGate(ctx, config, config.backGateX, "后门", "#9fd8ff");

  drawLane(ctx, laneY("left"), "左眼视场（无标签纹脊）");
  drawLane(ctx, laneY("right"), "右眼视场（无标签纹脊）");
  drawLane(ctx, laneY("truth"), showTruth ? "真实平面轨迹（档案真值）" : "真实平面轨迹（已隐藏）");

  drawEyeLane(ctx, snap, "left", laneY("left"), config);
  drawEyeLane(ctx, snap, "right", laneY("right"), config);
  if (showTruth) drawTruthLane(ctx, snap);
  else drawHiddenTruth(ctx, snap, config);

  if (reading) drawTracks(ctx, reading);
  drawDoorpostMarkers(ctx, config, snap);
  drawFrameTag(ctx, snap, reading);
}

function drawGate(
  ctx: CanvasRenderingContext2D,
  _config: BinocularConfig,
  x: number,
  label: string,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(x, 64);
  ctx.lineTo(x, 540);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.moveTo(x - APERTURE_HALF_WIDTH, 70);
  ctx.lineTo(x - APERTURE_HALF_WIDTH, 534);
  ctx.moveTo(x + APERTURE_HALF_WIDTH, 70);
  ctx.lineTo(x + APERTURE_HALF_WIDTH, 534);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.font = "600 13px monospace";
  ctx.fillText(label, x - 16, 56);
  ctx.restore();
}

function drawLane(ctx: CanvasRenderingContext2D, y: number, label: string) {
  ctx.save();
  ctx.strokeStyle = "#46533f";
  ctx.setLineDash([6, 7]);
  ctx.beginPath();
  ctx.moveTo(40, y);
  ctx.lineTo(WORLD.width - 40, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#9fb08c";
  ctx.font = "11px monospace";
  ctx.fillText(label, 44, y - RIDGE_HALF - 10);
  ctx.restore();
}

function ridgeColor(brightness: number) {
  const alpha = Math.min(1, 0.28 + brightness * 0.72);
  return `rgba(214, 232, 178, ${alpha.toFixed(3)})`;
}

function drawEyeLane(
  ctx: CanvasRenderingContext2D,
  snap: FrameSnapshot,
  eye: "left" | "right",
  y: number,
  config: BinocularConfig,
) {
  const frame = snap.eyes[eye];
  if (frame.shuttered) {
    ctx.save();
    ctx.fillStyle = "#101410";
    ctx.fillRect(40, y - RIDGE_HALF, WORLD.width - 80, RIDGE_HALF * 2);
    ctx.fillStyle = "#c98f8f";
    ctx.font = "600 13px monospace";
    ctx.fillText(`${eye === "left" ? "左" : "右"}眼整段遮光，无纹脊可见`, 360, y + 5);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.fillStyle = ridgeColor(1 - config.eyes[eye].occlusion);
  for (const ridge of frame.visible) {
    ctx.globalAlpha = Math.min(1, 0.35 + ridge.brightness);
    ctx.fillRect(ridge.x - 2, y - RIDGE_HALF, 4, RIDGE_HALF * 2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#8fa383";
  ctx.font = "10px monospace";
  ctx.fillText(
    `可见 ${frame.visible.length} 条 · 遮光 ${Math.round(config.eyes[eye].occlusion * 100)}% · 延迟 ${config.eyes[eye].delayFrames}f`,
    WORLD.width - 330,
    y - RIDGE_HALF - 10,
  );
  ctx.restore();
}

function drawTruthLane(ctx: CanvasRenderingContext2D, snap: FrameSnapshot) {
  ctx.save();
  snap.truth.forEach((t, index) => {
    ctx.fillStyle = index % 2 === 0 ? "#b7d77a" : "#7fae6a";
    ctx.fillRect(t.x - 2, laneY("truth") - RIDGE_HALF, 4, RIDGE_HALF * 2);
    ctx.fillStyle = "#dcebb4";
    ctx.font = "9px monospace";
    ctx.fillText(String(t.ridgeId), t.x - 3, laneY("truth") + RIDGE_HALF + 14);
  });
  ctx.restore();
}

function drawHiddenTruth(
  ctx: CanvasRenderingContext2D,
  snap: FrameSnapshot,
  config: BinocularConfig,
) {
  // 观察端只看得见重复纹脊、看不到编号：画无标号的暗纹
  ctx.save();
  for (const t of snap.truth) {
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = "#8fae72";
    ctx.fillRect(t.x - 2, laneY("truth") - RIDGE_HALF, 4, RIDGE_HALF * 2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#7c8c72";
  ctx.font = "11px monospace";
  ctx.fillText(
    `观察端仅有重复纹脊，无配对标签（周期 ${config.period}）`,
    340,
    laneY("truth") + 4,
  );
  ctx.restore();
}

function drawTracks(
  ctx: CanvasRenderingContext2D,
  reading: FrameInterpretation,
) {
  ctx.save();
  for (const track of reading.tracks) {
    if (track.excluded) continue;
    const color = track.disparity >= 0 ? "#e7ff96" : "#9fd8ff";
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(track.left.x, laneY("left") + RIDGE_HALF);
    ctx.lineTo(track.right.x, laneY("right") - RIDGE_HALF);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  if (reading.nearestNeighborSwitch) {
    ctx.strokeStyle = "#ff9d6b";
    ctx.lineWidth = 2;
    ctx.strokeRect(
      42,
      laneY("left") - RIDGE_HALF - 6,
      WORLD.width - 84,
      (laneY("right") - laneY("left")) + RIDGE_HALF * 2 + 12,
    );
    ctx.fillStyle = "#ff9d6b";
    ctx.font = "600 12px monospace";
    ctx.fillText("⚠ 逐帧最近邻在此偷换身份（深度翻转风险）", 470, laneY("left") - RIDGE_HALF - 12);
  }
  ctx.restore();
}

function drawDoorpostMarkers(
  ctx: CanvasRenderingContext2D,
  config: BinocularConfig,
  snap: FrameSnapshot,
) {
  const dp = doorpostSides(config, snap);
  ctx.save();
  ctx.font = "11px monospace";
  const label: Record<string, string> = {
    "before-post": "门柱前侧",
    "after-post": "门柱后侧",
    shuttered: "被遮挡",
    unseen: "未入视场",
  };
  (["left", "right"] as const).forEach((eye, i) => {
    const side = dp[eye];
    const y = i === 0 ? 96 : 112;
    ctx.fillStyle = side === "shuttered" ? "#c98f8f" : "#d8c486";
    ctx.fillText(`${eye === "left" ? "左" : "右"}眼：${label[side]}`, 44, y);
  });
  ctx.restore();
}

function drawFrameTag(
  ctx: CanvasRenderingContext2D,
  snap: FrameSnapshot,
  reading: FrameInterpretation | undefined,
) {
  ctx.save();
  ctx.fillStyle = "#e3eccf";
  ctx.font = "600 12px monospace";
  const phaseText =
    snap.phase === "outward"
      ? "正向（前→后）"
      : snap.phase === "inward"
        ? "回程（后→前）"
        : "转向区";
  ctx.fillText(
    `帧 ${snap.frame} · ${phaseText}${reading ? ` · 表观门位：${reading.side === "front" ? "前门" : "后门"}` : ""}`,
    44,
    40,
  );
  ctx.restore();
}
