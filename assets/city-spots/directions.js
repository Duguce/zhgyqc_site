import { state, ui, syncRouteActions } from "./state.js";
import { formatDuration, readSegment, routeProgress, routeSummary } from "./route.mjs";
import { drawPath, removePath } from "./map-style.js";
import { modes } from "./icons.js";
import { renderPinnedPlaces, setStatus } from "./view.js";

const segmentLines = new Map();
const queue = [];
let activeRequest = null;
let nextTimer;

function clearLines(index) {
  segmentLines.get(index)?.forEach(removePath);
  segmentLines.delete(index);
}

function stopQueries() {
  clearTimeout(nextTimer);
  clearTimeout(activeRequest?.timer);
  activeRequest = null;
  queue.length = 0;
  segmentLines.forEach((_, index) => clearLines(index));
}

function resetSegment(place, loading) {
  place.segment = null;
  place.segmentTraffic = null;
  place.segmentTrafficLoading = loading;
}

export function clearRouteDisplay() {
  stopQueries();
  state.isRouteActive = false;
  state.pinnedPlaces.forEach(place => resetSegment(place, false));
  ui.routeInfo.classList.add("is-hidden");
  ui.routeInfo.textContent = "";
  syncRouteActions();
}

function fitRoute() {
  if (!state.isRouteActive) return;
  const map = document.getElementById("city-spots-map");
  const padding = Math.min(56, Math.floor(Math.min(map.clientWidth, map.clientHeight) * .15));
  const lngs = state.pinnedPlaces.map(place => place.lng);
  const lats = state.pinnedPlaces.map(place => place.lat);
  const bounds = new AMap.Bounds(
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)]
  );
  state.map.setBounds(bounds, false, [padding, padding, padding, padding]);
}

export function optimizeRoute() {
  if (!state.ready || state.switchingCity || state.pinnedPlaces.length < 2) return;
  state.isRouteActive = true;
  // On mobile the sheet first moves from full to half height. Fit to the final map.
  const sheet = document.querySelector(".city-spots-shell").getAnimations()
    .find(animation => animation.transitionProperty === "grid-template-rows");
  if (sheet) sheet.finished.then(fitRoute, fitRoute);
  else fitRoute();
  ui.routeInfo.classList.remove("is-hidden");
  queryAllSegments();
}

export function queryAllSegments() {
  if (!state.isRouteActive || state.pinnedPlaces.length < 2) return;
  stopQueries();
  state.pinnedPlaces.slice(0, -1).forEach((place, index) => {
    resetSegment(place, true);
    queue.push(index);
  });
  showProgress();
  queryNext();
}

export function querySingleSegment(index) {
  if (!state.isRouteActive || index < 0 || index >= state.pinnedPlaces.length - 1) return;
  clearLines(index);
  resetSegment(state.pinnedPlaces[index], true);

  // A changed leg jumps to the front. Other legs keep their results or queue positions.
  const queued = queue.indexOf(index);
  if (queued >= 0) queue.splice(queued, 1);
  queue.unshift(index);
  if (activeRequest?.index === index) {
    clearTimeout(activeRequest.timer);
    activeRequest = null;
  }
  showProgress();
  if (!activeRequest) {
    clearTimeout(nextTimer);
    queryNext();
  }
}

function queryNext() {
  if (!queue.length || activeRequest) return;
  const index = queue.shift();
  const from = state.pinnedPlaces[index];
  const to = state.pinnedPlaces[index + 1];
  const start = [from.lng, from.lat];
  const end = [to.lng, to.lat];
  const mode = from.segmentMode || state.transportMode;
  const label = modes[mode].label;
  const request = { index };
  activeRequest = request;

  function finish(status, result) {
    // Late responses after a timeout, transport change, reorder or reset are stale.
    if (request !== activeRequest) return;
    clearTimeout(request.timer);
    activeRequest = null;
    from.segmentTrafficLoading = false;
    from.segmentTraffic = label + (status === "timeout" ? "查询超时" : "路线不可用");
    try {
      const segment = status === "complete" && readSegment(result);
      if (segment) {
        const { meters, seconds, path } = segment;
        const approximate = !path.length;
        const distance = meters < 1000 ? Math.round(meters) + " 米" : (meters / 1000).toFixed(1) + " km";
        const time = seconds ? " · " + formatDuration(seconds) : "";
        segmentLines.set(index, drawPath(approximate ? [start, end] : path, mode, approximate));
        from.segment = segment;
        from.segmentTraffic = label + " · " + distance + time + (approximate ? " · 地图为直线示意" : "");
      }
    } catch {
      from.segmentTraffic = label + "路线解析或绘制失败";
    }
    showProgress();
    if (queue.length) nextTimer = setTimeout(queryNext, 400);
  }

  request.timer = setTimeout(() => finish("timeout"), 12000);
  const service = state[mode];
  if (!service?.search) return finish("error");
  try {
    service.search(start, end, finish);
  } catch {
    finish("error");
  }
}

function showProgress() {
  const places = state.pinnedPlaces;
  const count = places.length - 1;
  const { loading, failed } = routeProgress(places);
  renderPinnedPlaces();
  syncRouteActions();

  if (loading) {
    ui.routeInfo.textContent = "正在规划路线 · " + (count - loading) + " / " + count;
    setStatus("正在计算各段路线…");
    return;
  }
  if (failed) {
    const message = failed === count ? "未能生成路线" : failed + " 段路线不可用";
    ui.routeInfo.textContent = message;
    setStatus(message + "，请切换交通方式或重新生成。");
    return;
  }

  const summary = routeSummary(places);
  const time = summary.seconds ? " · <strong>" + formatDuration(summary.seconds) + "</strong>" : "";
  const distance = summary.totalKm < 1 ? Math.round(summary.totalKm * 1000) + " 米" : summary.totalKm.toFixed(1) + " km";
  ui.routeInfo.innerHTML = "<strong>" + distance + "</strong>" + time;
  const approximate = places.slice(0, -1).some(place => !place.segment.path.length);
  setStatus(approximate ? "路线已生成，缺少轨迹的路段用直线示意。" : "已按地点顺序生成路线。");
}
