import { state, ui, syncRouteActions } from "./state.js";
import { formatDuration, routeLegs, routeProgress, routeSummary } from "./route.mjs";
import { drawPath, removePath } from "./map-style.js";
import { revealRouteMap, scheduleRouteFit } from "./panel.js";
import { modes } from "./icons.js";
import { renderPinnedPlaces, setStatus } from "./view.js";
import { route } from "./provider.js";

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
  activeRequest?.abort();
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

export function optimizeRoute(force = false) {
  if (!state.ready || state.switchingCity || state.pinnedPlaces.length < 2) return;
  state.isRouteActive = true;
  ui.routeInfo.classList.remove("is-hidden");
  queryAllSegments(force);
}

export function queryAllSegments(force = false) {
  if (!state.isRouteActive || state.pinnedPlaces.length < 2) return;
  revealRouteMap();
  stopQueries();
  const legs = routeLegs(state.pinnedPlaces, state.loop);
  state.pinnedPlaces.forEach((place, index) => {
    resetSegment(place, index < legs.length);
    if (index < legs.length) queue.push({index, force});
  });
  showProgress();
  queryNext();
}

function resetQuery(index, rerun) {
  clearLines(index);
  resetSegment(state.pinnedPlaces[index], rerun);

  // A changed leg jumps to the front. Other legs keep their results or queue positions.
  const queued = queue.findIndex(item => item.index === index);
  if (queued >= 0) queue.splice(queued, 1);
  if (rerun) queue.unshift({ index });
  if (activeRequest?.index === index) {
    activeRequest.abort();
    activeRequest = null;
  }
  showProgress();
  queryNext();
}

export function querySingleSegment(index) {
  if (!state.isRouteActive || index < 0 || index >= routeLegs(state.pinnedPlaces, state.loop).length) return;
  revealRouteMap();
  resetQuery(index, true);
}

// Toggling the return should never re-query the outward journey.
export function updateLoop() {
  resetQuery(state.pinnedPlaces.length - 1, state.loop);
}

function paint(index, place, to, mode, segment) {
  const { meters, seconds, path } = segment;
  const approximate = path.length < 2;
  const points = approximate ? [[place.lng, place.lat], [to.lng, to.lat]] : path;
  segmentLines.set(index, drawPath(points, mode, approximate));
  const distance = meters < 1000 ? Math.round(meters) + " 米" : (meters / 1000).toFixed(1) + " km";
  const time = seconds ? " · " + formatDuration(seconds) : "";
  place.segment = segment;
  place.segmentTraffic = modes[mode].label + " · " + distance + time + (approximate ? " · 地图为直线示意" : "");
}

export function suspendPlan() {
  stopQueries();
}

export function resumePlan() {
  if (!state.isRouteActive) return;
  stopQueries();
  const places = state.pinnedPlaces;
  routeLegs(places, state.loop).forEach((from, index) => {
    if (from.segment) {
      paint(index, from, places[index + 1] || places[0], from.segmentMode || state.transportMode, from.segment);
    } else if (from.segmentTrafficLoading) queue.push({ index });
  });
  showProgress();
  queryNext();
}

async function queryNext() {
  if (!queue.length || activeRequest) return;
  const { index, force } = queue.shift();
  const from = state.pinnedPlaces[index];
  const to = state.pinnedPlaces[index + 1] || state.pinnedPlaces[0];
  const mode = from.segmentMode || state.transportMode;
  const request = new AbortController();
  request.index = index;
  activeRequest = request;
  try {
    const segment = await route(from, to, mode, request.signal, force);
    if (request !== activeRequest) return;
    paint(index, from, to, mode, segment);
  } catch (error) {
    if (request !== activeRequest) return;
    from.segmentTraffic = modes[mode].label + (error.name === "TimeoutError" ? "查询超时" : "路线不可用");
  }
  activeRequest = null;
  from.segmentTrafficLoading = false;
  showProgress();
  if (queue.length) nextTimer = setTimeout(queryNext, 300);
}

function showProgress() {
  const places = state.pinnedPlaces;
  const legs = routeLegs(places, state.loop);
  const count = legs.length;
  const { loading, failed } = routeProgress(places, state.loop);
  renderPinnedPlaces();
  syncRouteActions();

  if (loading) {
    ui.routeInfo.textContent = "正在规划路线 · " + (count - loading) + " / " + count;
    setStatus("正在计算各段路线…");
    return;
  }
  // Fit once per finished batch, including partial results and single-leg changes.
  scheduleRouteFit();
  if (failed) {
    const message = failed === count ? "未能生成路线" : failed + " 段路线不可用";
    ui.routeInfo.textContent = message;
    setStatus(message + "，请切换交通方式或重新生成。");
    return;
  }

  updateSummary();
  const approximate = legs.some(place => place.segment.path.length < 2);
  setStatus(approximate ? "路线已生成，缺少轨迹的路段用直线示意。" : "已按地点顺序生成路线。");
}

export function updateSummary() {
  if (!state.isRouteActive || !routeProgress(state.pinnedPlaces, state.loop).complete) return;
  const summary = routeSummary(state.pinnedPlaces, state.loop);
  const time = summary.seconds ? " · <strong>" + formatDuration(summary.seconds) + "</strong>" : "";
  const distance = summary.totalKm < 1 ? Math.round(summary.totalKm * 1000) + " 米" : summary.totalKm.toFixed(1) + " km";
  const stay = summary.staySeconds ? " · " + (time ? "含停留 " : "仅停留 ") + formatDuration(summary.staySeconds) : "";
  ui.routeInfo.innerHTML = "<strong>" + distance + "</strong>" + time + stay;
}
