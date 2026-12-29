import { modes } from "./icons.js";
import { state } from "./state.js";

const dark = () => document.documentElement.dataset.theme === "dark";
const mapStyle = () => dark() ? "amap://styles/darkblue" : "amap://styles/whitesmoke";
const paths = new Map();
function stroke(mode) {
  if (mode.startsWith("#")) return mode;
  return modes[mode][dark() ? "dark" : "color"];
}

export async function createMap(AMapRef, options) {
  const map = new AMapRef.Map("city-spots-map", { ...options, resizeEnable: true, mapStyle: mapStyle() });
  // The SDK itself may load even when the tile service rejects the domain.
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      map.destroy?.();
      reject(new Error("地图底图加载超时"));
    }, 12000);
    map.on("complete", function ready() {
      clearTimeout(timer);
      map.off("complete", ready);
      resolve();
    });
  });
  new MutationObserver(() => {
    map.setMapStyle?.(mapStyle());
    for (const [line, mode] of paths) {
      line.setOptions?.({strokeColor: mode ? stroke(mode) : dark() ? "#13283c" : "#fff"});
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  document.getElementById("zoom-in").onclick = () => map.zoomIn();
  document.getElementById("zoom-out").onclick = () => map.zoomOut();
  return map;
}

export function markerContent(number) {
  const pin = document.createElement("span");
  pin.className = number ? "map-pin" : "map-pin pending-pin";
  pin.textContent = number || "";
  return pin;
}

// A single outline replaces the four overlaid polylines. Dashed lines are
// reserved for straight-line estimates, even in a mixed-mode trip.
export function drawPath(path, mode, approximate = false) {
  const options = { path, lineCap: "round", lineJoin: "round", bubble: false,
    strokeStyle: approximate ? "dashed" : "solid", strokeDasharray: [7, 6] };
  const outline = new AMap.Polyline({ ...options, strokeColor: dark() ? "#13283c" : "#fff",
    strokeWeight: 7, strokeOpacity: 0.9, zIndex: 70 });
  const line = new AMap.Polyline({ ...options, strokeColor: stroke(mode),
    strokeWeight: 4, zIndex: 71 });
  for (const layer of [outline, line]) layer.setMap(state.map);
  paths.set(outline, null);
  paths.set(line, mode);
  return [outline, line];
}

export function removePath(line) {
  paths.delete(line);
  line.setMap(null);
}
