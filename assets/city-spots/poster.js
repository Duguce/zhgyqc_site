import { state, ui, canExportRoute, syncRouteActions } from "./state.js";
import { setStatus } from "./view.js";
import { formatDuration, routeBounds, routeLegs, routeSummary } from "./route.mjs";
import { modes, paths } from "./icons.js";

// Printable paper stays light regardless of the active map theme.
const paper = "#faf9f4", ink = "#243343", muted = "#596871", seal = "#a44e38";
const serif = 'Georgia, "Songti SC", STSong, SimSun, serif';
const sans = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
const nameFont = "600 26px " + sans;
const addressFont = "19px " + sans;

function text(ctx, str, x, y, font, color = ink, align = "left", width = 630) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y, width);
}

function stroke(ctx, path, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

function badge(ctx, index, last, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = paper;
  ctx.stroke();
  ctx.fillStyle = last ? seal : ink;
  ctx.fill();
  text(ctx, index + 1, x, y + radius * 0.34, "600 " + radius + "px " + sans, paper, "center", 1.55 * radius);
}

function drawMap(ctx, places, height, loop) {
  ctx.save();
  ctx.translate(40, 146);
  const width = 640;
  ctx.fillStyle = "#e8efed";
  ctx.fillRect(0, 0, width, height);
  const grid = new Path2D();
  for (let x = 20; x < width; x += 40) { grid.moveTo(x, 0); grid.lineTo(x, height); }
  for (let y = 27; y < height; y += 40) { grid.moveTo(0, y); grid.lineTo(width, y); }
  stroke(ctx, grid, "#d6e0df");

  text(ctx, "路线示意", 17, 30, "17px " + sans, muted);
  text(ctx, "N", width - 28, 29, "bold 16px " + serif, muted, "center");
  ctx.fillStyle = muted;
  ctx.fill(new Path2D("M612 35 L620 61 L612 55 L604 61 Z"));

  // Local equirectangular projection. Include detours beyond the stop bounds.
  const pins = places.map(p => [p.lng, p.lat]);
  const lines = routeLegs(places, loop).map((p, i) =>
    p.hasPath ? p.segment.path : [pins[i], pins[i + 1] || pins[0]]);
  const { west: left, east: right, north: top, south: bottom } = routeBounds(places);
  const lonScale = Math.cos((top + bottom) * Math.PI / 360);
  const scale = Math.min((width - 116) / ((right - left) * lonScale), (height - 98) / (top - bottom), 1e8);
  const project = ([lng, lat]) => [
    width / 2 + (lng - (left + right) / 2) * scale * lonScale,
    height / 2 + 8 - (lat - (top + bottom) / 2) * scale
  ];
  lines.forEach((line, i) => {
    const route = new Path2D();
    route.moveTo(...project(line[0]));
    for (let j = 1; j < line.length; j++) route.lineTo(...project(line[j]));
    stroke(ctx, route, paper, 9);
    if (!places[i].hasPath) ctx.setLineDash([7, 9]);
    stroke(ctx, route, modes[places[i].mode].color, 4.5);
    ctx.setLineDash([]);
  });

  // Keep the actual pin position visible when nearby stops need offset labels.
  const labels = [];
  pins.map(project).forEach(([x, y], i) => {
    let cx = x, cy = y;
    for (let n = 0; labels.some(([a, b]) => Math.hypot(a - cx, b - cy) < 36); n++) {
      if (n > 60) {
        ctx.fillStyle = ink;
        ctx.fillRect(x - 3, y - 3, 6, 6);
        return;
      }
      const offset = 36 + 36 * Math.floor(n / 12);
      const angle = n * Math.PI / 6;
      cx = Math.min(width - 24, Math.max(24, x + offset * Math.cos(angle)));
      cy = Math.min(height - 24, Math.max(72, y + offset * Math.sin(angle)));
    }
    if (cx !== x || cy !== y) {
      const leader = new Path2D();
      leader.moveTo(x, y);
      leader.lineTo(cx, cy);
      stroke(ctx, leader, muted, 1.5);
    }
    labels.push([cx, cy, i]);
  });
  // Draw leaders first so they never cross other stop numbers.
  for (const [x, y, i] of labels) badge(ctx, i, i === (loop ? 0 : places.length - 1), x, y, 15);
  ctx.restore();
}

function wrap(ctx, value, font) {
  ctx.font = font;
  const lines = [];
  let line = "";
  for (const ch of String(value)) {
    if (ctx.measureText(line + ch).width > 560) {
      lines.push(line);
      line = "";
    }
    line += ch;
  }
  lines.push(line);
  return lines;
}

function distance(meters) {
  return meters < 1000 ? Math.round(meters) + " 米" : (meters / 1000).toFixed(1) + " km";
}

export function renderPoster(city, places, date, time, loop = false, heading = "City Spots") {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const mapHeight = 294 + Math.min(320, Math.max(0, places.length - 6) * 20);
  const mapBottom = 146 + mapHeight;
  let y = mapBottom + 128;
  const rows = places.map(p => {
    const names = wrap(ctx, p.name || "未命名地点", nameFont);
    const address = wrap(ctx, p.address || p.lng.toFixed(5) + ", " + p.lat.toFixed(5), addressFont);
    if (p.stay) address.push("停留 " + formatDuration(p.stay * 60));
    const row = { names, address, y };
    y += names.length * 36 + address.length * 29 + 70;
    return row;
  });
  const height = y + (loop ? 112 : 28);
  // Bound both canvas area and long edge on mobile. Never crop the final stops.
  const scale = Math.min(2, 8192 / height, Math.sqrt(12000000 / (720 * height)));
  if (scale < 0.75) return null;
  canvas.width = Math.ceil(720 * scale);
  canvas.height = Math.ceil(height * scale);
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 721, height + 1);

  const wander = heading === "Wander";
  text(ctx, wander ? "W A N D E R    /    城市漫游纪念卡" : "C I T Y   S P O T S", 42, 48, "600 16px " + sans, muted);
  text(ctx, city, 38, 116, "bold 56px " + serif, ink, "left", 358);
  const stamp = Math.min(358, ctx.measureText(city).width) + 55;
  ctx.fillStyle = seal;
  ctx.fillRect(stamp, 69, 25, 49);
  text(ctx, wander ? "漫" : "行", stamp + 12, 89, "bold 19px " + serif, paper, "center");
  text(ctx, wander ? "游" : "记", stamp + 12, 111, "bold 19px " + serif, paper, "center");
  text(ctx, date, 680, 88, "28px " + serif, ink, "right");
  if (time) text(ctx, time + " 生成", 680, 117, "18px " + sans, muted, "right");
  drawMap(ctx, places, mapHeight, loop);

  const summary = routeSummary(places, loop);
  const summaryY = mapBottom + 55;
  const summaryFont = "600 24px " + sans;
  text(ctx, places.length + " 站" + (loop ? " · 环线" : ""), 42, summaryY, summaryFont);
  text(ctx, "全程 " + distance(summary.totalKm * 1000), 330, summaryY, summaryFont, ink, "center", 245);
  text(ctx, summary.seconds ? "约 " + formatDuration(summary.seconds) : "用时待定", 678, summaryY, summaryFont, ink, "right", 212);
  stroke(ctx, new Path2D("M40 " + (mapBottom + 85) + "H680"), "#c0cbc9");

  rows.forEach(({ names, address, y }, i) => {
    const last = i === places.length - 1;
    const place = places[i];
    const baseline = y - 8;
    badge(ctx, i, last && !loop, 62, baseline, 19);
    for (const line of names) { text(ctx, line, 108, y, nameFont); y += 36; }
    for (const line of address) { text(ctx, line, 108, y - 3, addressFont, muted); y += 29; }
    if (last && !loop) return;
    const { color, label } = modes[place.mode];
    const segment = place.segment;
    const rail = new Path2D();
    rail.moveTo(62, baseline + 29);
    rail.lineTo(62, (last ? height - 112 : rows[i + 1].y) - 37);
    stroke(ctx, rail, color, 2);
    ctx.save();
    ctx.translate(108, y - 3);
    stroke(ctx, new Path2D(paths[place.mode]), color, 1.7);
    ctx.restore();
    const details = [label, distance(segment.meters), formatDuration(segment.seconds)];
    if (!place.hasPath) details.push("图中以直线示意");
    text(ctx, details.join("  ·  "), 144, y + 16, "500 19px " + sans, color, "left", 532);
  });

  if (loop) {
    badge(ctx, 0, true, 62, y - 8, 19);
    text(ctx, "返回 · " + places[0].name, 108, y, nameFont, ink, "left", 560);
  }
  stroke(ctx, new Path2D("M40 " + (height - 77) + "H680"), "#c0cbc9");
  text(ctx, "路线数据来自高德地图", 40, height - 35, "17px " + sans, muted);
  text(ctx, "zhgyqc.site", 680, height - 35, "italic 22px " + serif, muted, "right");
  return canvas;
}

export async function download(canvas, name, current = () => true) {
  const blob = canvas && await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (canvas) canvas.width = 0;
  if (!blob) throw new Error("无法生成图片，请精简后重试。");
  if (!current()) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name + ".png";
  document.body.append(link);
  try { link.click(); }
  finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
}

export async function exportRoutePoster() {
  if (!canExportRoute()) return;
  const city = state.currentCity.label;
  const now = new Date();
  const pad = n => String(n).padStart(2, "0");
  const date = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())];
  const time = [pad(now.getHours()), pad(now.getMinutes())];
  state.exporting = true;
  syncRouteActions();
  ui.exportRouteImageButton.classList.add("is-loading");
  const progress = "正在生成路线图片…";
  setStatus(progress);
  // The user may already be editing a new route when PNG encoding finishes.
  function finish(message) {
    if (ui.status.textContent === progress) setStatus(message);
  }
  try {
    const places = state.pinnedPlaces.map(p => ({
      ...p, mode: p.segmentMode || state.transportMode, hasPath: p.segment?.path?.length >= 2
    }));
    const canvas = renderPoster(city, places, date.join(" / "), time.join(":"), state.loop);
    if (!canvas) return finish("行程过长，请分段导出。");
    await download(canvas, "路线清单-" + city + "-" + date.join("") + "-" + time.join(""));
    finish("已导出" + city + "路线图片。");
  } catch {
    finish("导出失败，请稍后重试或缩短行程。");
  } finally {
    ui.exportRouteImageButton.classList.remove("is-loading");
    state.exporting = false;
    syncRouteActions();
  }
}
