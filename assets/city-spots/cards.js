// No navigation or QR service is contacted at export time.
import { qrcode } from "./vendor/qrcode-generator-2.0.4.mjs";

const serif = 'Georgia, "Songti SC", STSong, SimSun, serif';
const sans = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
const paper = "#faf9f4", ink = "#243343", muted = "#52687a", seal = "#a44e38";

export function invitation(city, { place, time, note }) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const wrap = (value, font) => {
    ctx.font = font;
    const lines = [];
    let line = "";
    for (const c of String(value || "").replace(/\s+/g, " ").trim()) {
      if (ctx.measureText(line + c).width > 612) {
        lines.push(line);
        line = "";
      }
      line += c;
    }
    if (line) lines.push(line);
    return lines;
  };
  const nameFont = "bold 40px " + serif, detailFont = "22px " + sans;
  const names = wrap(place.name, nameFont);
  const address = wrap(place.address, detailFont);
  const memo = wrap(note, detailFont);
  const height = 562 + names.length * 56 + (address.length + memo.length) * 34 + (time ? 62 : 0);
  if (height > 3000) throw new Error("邀请内容太长，请精简后重试。");
  canvas.width = 1440;
  canvas.height = 2 * height;
  ctx.scale(2, 2);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 720, height);
  function text(value, x, y, font, color = ink) {
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.fillText(value, x, y, 620);
  }
  function rule(y) {
    ctx.fillStyle = "#c3cfcd";
    ctx.fillRect(50, y, 620, 1);
  }
  text("City Spots", 50, 74, "italic 36px " + serif);
  text("M E E T   /   相约见面", 52, 110, "600 16px " + sans, muted);
  ctx.textAlign = "right";
  text(city, 668, 76, "bold 24px " + serif, seal);
  rule(139);
  ctx.textAlign = "left";
  let y = 203;
  for (const line of names) { text(line, 50, y, nameFont); y += 56; }
  for (const line of address) { text(line, 52, y - 9, detailFont, muted); y += 34; }
  if (time) { text(time, 50, y + 11, "600 28px " + sans); y += 62; }
  for (const line of memo) { text(line, 52, y, detailFont); y += 34; }
  rule(y + 8);

  const code = qrcode(0, "M");
  const position = place.lng.toFixed(6) + "," + place.lat.toFixed(6);
  code.addData("https://uri.amap.com/marker?position=" + position +
    "&name=" + encodeURIComponent([...place.name].slice(0, 36).join("")) + "&coordinate=gaode");
  code.make();
  const count = code.getModuleCount();
  const cell = Math.floor(480 / (count + 8)) / 2;
  const left = 360 - cell * count / 2, top = y + 158 - cell * count / 2;
  ctx.fillStyle = "#fff";
  ctx.fillRect(240, y + 38, 240, 240);
  ctx.fillStyle = ink;
  for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) {
    if (code.isDark(i, j)) ctx.fillRect(left + j * cell, top + i * cell, cell, cell);
  }
  ctx.textAlign = "center";
  text("扫码在高德地图查看会面地点", 360, y + 319, "18px " + sans, muted);
  return canvas;
}
