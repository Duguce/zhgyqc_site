import { state, ui } from "./state.js";
import { formatDuration, routePoints, routeSummary } from "./route.mjs";
import { renderPinnedPlaces, setStatus } from "./view.js";

var routePolylines = [];       // flat list for bulk clear
var segmentPolylines = [];     // per-segment arrays: segmentPolylines[i] = [poly1, poly2, ...]
var routeVersion = 0;

export function clearRouteDisplay() {
  clearPolylines();
  state.isRouteActive = false;

  state.pinnedPlaces.forEach(function (place) {
    place.segment = null;
    place.segmentTraffic = null;
    place.segmentTrafficLoading = false;
    if (place.marker) {
      place.marker.setLabel({ content: "", offset: null });
    }
  });

  ui.routeInfo.classList.add("is-hidden");
  ui.routeInfo.textContent = "";
  ui.routeMode.classList.add("is-hidden");
}

function clearPolylines() {
  routeVersion++;
  routePolylines.forEach(function (line) { line.setMap(null); });
  routePolylines = [];
  segmentPolylines = [];
}

function clearSegmentPolylines(index) {
  if (!segmentPolylines[index] || !segmentPolylines[index].length) { return; }
  var segLines = segmentPolylines[index];
  segLines.forEach(function (line) { line.setMap(null); });
  routePolylines = routePolylines.filter(function (line) {
    return segLines.indexOf(line) === -1;
  });
  segmentPolylines[index] = [];
  // cleared per-segment polylines above
}

function displayRoute(orderedPlaces) {
  clearRouteDisplay();
  state.isRouteActive = true;

  orderedPlaces.forEach(function (place, idx) {
    var marker = place.marker;
    if (!marker) { return; }

    var isStart = (idx === 0);
    var isEnd = (idx === orderedPlaces.length - 1);
    var labelContent = "<div style='" +
      "display:inline-flex;align-items:center;justify-content:center;" +
      "width:22px;height:22px;border-radius:999px;" +
      (isStart ? "background:linear-gradient(135deg,#16a34a,#15803d);" :
       isEnd ? "background:linear-gradient(135deg,#e9a54a,#d97706);" :
       "background:linear-gradient(135deg,#0b91d8,#0a74bb);") +
      "color:#fff;font-size:11px;font-weight:800;" +
      "box-shadow:0 3px 10px rgba(0,0,0,0.25);" +
      "'>" + (idx + 1) + "</div>";

    marker.setLabel({
      content: labelContent,
      direction: "top",
      offset: new AMap.Pixel(0, -8)
    });

  });

  ui.routeInfo.classList.remove("is-hidden");
  ui.routeMode.classList.remove("is-hidden");

  // Fit map to show all markers
  if (orderedPlaces.length >= 2) {
    var allLngLats = orderedPlaces.map(function (p) { return [p.lng, p.lat]; });
    var bounds = new AMap.Bounds(
      [Math.min.apply(null, allLngLats.map(function(c) { return c[0]; })),
       Math.min.apply(null, allLngLats.map(function(c) { return c[1]; }))],
      [Math.max.apply(null, allLngLats.map(function(c) { return c[0]; })),
       Math.max.apply(null, allLngLats.map(function(c) { return c[1]; }))]
    );
    state.map.setBounds(bounds, false, [60, 60, 60, 120]);
  }

  // Kick off per-segment driving/walking/riding queries with real route drawing
  queryAllSegments();
}

export function queryAllSegments() {
  if (state.pinnedPlaces.length < 2) { return; }

  // Clear old route lines before drawing new ones
  clearPolylines();

  var version = routeVersion;
  // Mark all segments as loading, clear previous results
  for (var i = 0; i < state.pinnedPlaces.length - 1; i++) {
    state.pinnedPlaces[i].segment = null;
    state.pinnedPlaces[i].segmentTraffic = null;
    state.pinnedPlaces[i].segmentTrafficLoading = true;
  }
  renderPinnedPlaces();
  updateRouteInfoSummary();

  function querySegment(index) {
    if (version !== routeVersion) return;
    if (index >= state.pinnedPlaces.length - 1) {
      updateRouteInfoSummary();
      return;
    }
    if (!state.isRouteActive) { return; }

    doSegmentQuery(index, function () {
      setTimeout(function () { querySegment(index + 1); }, 400);
    });
  }

  querySegment(0);
}

export function querySingleSegment(index) {
  if (!state.isRouteActive) { return; }
  if (index < 0 || index >= state.pinnedPlaces.length - 1) { return; }
  // Only remove this segment's old polylines, keep others
  clearSegmentPolylines(index);
  doSegmentQuery(index, function () {
    updateRouteInfoSummary();
  });
}

function getSegmentService(index) {
  var segMode = state.pinnedPlaces[index].segmentMode || state.transportMode;
  if (segMode === "walking") return { service: state.walking, emoji: "🚶", label: "步行" };
  if (segMode === "riding")  return { service: state.riding,  emoji: "🚴", label: "骑行" };
  return { service: state.driving, emoji: "🚗", label: "驾车" };
}

function doSegmentQuery(index, callback) {
  var from = state.pinnedPlaces[index];
  var to = state.pinnedPlaces[index + 1];
  if (!from || !to) { callback(); return; }

  var version = routeVersion;
  var request = {};
  from.request = request;
  var svc = getSegmentService(index);
  if (!svc.service) {
    from.segmentTraffic = "路线不可用";
    from.segmentTrafficLoading = false;
    renderPinnedPlaces();
    callback();
    return;
  }

  svc.service.search(
    [from.lng, from.lat],
    [to.lng, to.lat],
    function (status, result) {
      if (!state.isRouteActive || version !== routeVersion) return;
      // A newer mode for this segment wins without stalling the rest of the queue.
      if (from.request !== request) { callback(); return; }

      try {
        var route = null;
        if (result) {
          if (result.routes && result.routes.length) {
            route = result.routes[0];
          } else if (result.route) {
            route = result.route;
          } else if (result.data && result.data.routes && result.data.routes.length) {
            route = result.data.routes[0];
          } else if (result.paths && result.paths.length) {
            route = result.paths[0];
          }
        }

        var hasRidingPayload = result && ((result.rides && result.rides.length) || (result.paths && result.paths.length) || result.path);
        if (status === "complete" && (route || hasRidingPayload)) {
          var distMeters = (route && route.distance) || (result && result.distance);
          var timeSec = (route && route.time) || (result && result.time);
          if ((!distMeters || !timeSec) && route && route.rides && route.rides.length) {
            distMeters = distMeters || route.rides[0].distance;
            timeSec = timeSec || route.rides[0].time;
          }
          if ((!distMeters || !timeSec) && result && result.rides && result.rides.length) {
            distMeters = distMeters || result.rides[0].distance;
            timeSec = timeSec || result.rides[0].time;
          }
          var meters = Number(distMeters);
          var seconds = Number(timeSec);
          from.segment = {
            meters: Number.isFinite(meters) && meters > 0 ? meters : 0,
            seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 0
          };
          var distText = from.segment.meters ? (from.segment.meters / 1000).toFixed(1) + "km" : "-";
          var timeLabel = from.segment.seconds ? "约" + formatDuration(from.segment.seconds) : "-";
          from.segmentTraffic = svc.emoji + " " + svc.label + " " + distText + " · " + timeLabel;

          var drawn = false;
          var routeCandidates = [];
          if (route) { routeCandidates.push(route); }
          if (result && result !== route) { routeCandidates.push(result); }
          for (var c = 0; c < routeCandidates.length; c++) {
            var candidate = routeCandidates[c];
            var drawnPts = drawSegmentPolyline(candidate, index);
            if (drawnPts >= 2) {
              drawn = true;
              break;
            }
          }
          // Fallback: if path extraction failed, draw straight line
          if (!drawn) {
            drawStraightSegment(route || result, index);
          }

        } else {
          from.segmentTraffic = svc.label + "路线不可用";
        }
      } catch (err) {
        from.segmentTraffic = svc.label + "绘制异常";
      } finally {
        from.segmentTrafficLoading = false;
        renderPinnedPlaces();
        callback();
      }
    }
  );
}

function drawSegmentPolyline(route, segmentIndex) {
  if (!route || !state.map) { return 0; }

  var pathPoints = routePoints(route);
  if (pathPoints.length < 2) { return 0; }

  // Color per mode
  var segMode = state.pinnedPlaces[segmentIndex].segmentMode || state.transportMode;
  var routeColor;
  if (segMode === "walking") {
    routeColor = "#10b981";  // green
  } else if (segMode === "riding") {
    routeColor = "#8b5cf6";  // purple
  } else {
    routeColor = "#0b91d8";  // blue (driving)
  }

  var lines = [];

  // Outer glow
  var outerGlow = new AMap.Polyline({
    path: pathPoints,
    strokeColor: routeColor,
    strokeWeight: segMode === 'riding' ? 18 : 14,
    strokeOpacity: segMode === 'riding' ? 0.14 : 0.08,
    lineJoin: "round", lineCap: "round",
    strokeStyle: "solid", showDir: false,
    zIndex: 1200
  });
  outerGlow.setMap(state.map);
  lines.push(outerGlow);

  // Inner glow
  var innerGlow = new AMap.Polyline({
    path: pathPoints,
    strokeColor: routeColor,
    strokeWeight: segMode === 'riding' ? 9 : 7,
    strokeOpacity: segMode === 'riding' ? 0.26 : 0.18,
    lineJoin: "round", lineCap: "round",
    strokeStyle: "solid", showDir: false,
    zIndex: 1201
  });
  innerGlow.setMap(state.map);
  lines.push(innerGlow);

  // White core
  var whiteCore = new AMap.Polyline({
    path: pathPoints,
    strokeColor: "#ffffff",
    strokeWeight: segMode === 'riding' ? 5.5 : 4.5,
    strokeOpacity: 0.85,
    lineJoin: "round", lineCap: "round",
    strokeStyle: "solid", showDir: false,
    zIndex: 1202
  });
  whiteCore.setMap(state.map);
  lines.push(whiteCore);

  // Main dashed line
  var main = new AMap.Polyline({
    path: pathPoints,
    strokeColor: routeColor,
    strokeWeight: segMode === 'riding' ? 4.6 : 3.2,
    strokeOpacity: segMode === 'riding' ? 1.0 : 0.92,
    lineJoin: "round", lineCap: "round",
    strokeStyle: "dashed",
    strokeDasharray: [18, 7],
    showDir: false,
    zIndex: 1203
  });
  main.setMap(state.map);
  lines.push(main);

  // Store per-segment polylines
  segmentPolylines[segmentIndex] = lines;
  routePolylines = routePolylines.concat(lines);
  return pathPoints.length;
}

function drawStraightSegment(route, segmentIndex) {
  if (!route || !state.map) { return; }
  var from = state.pinnedPlaces[segmentIndex];
  var to = state.pinnedPlaces[segmentIndex + 1];
  if (!from || !to) { return; }

  var segMode = state.pinnedPlaces[segmentIndex].segmentMode || state.transportMode;
  var routeColor = segMode === "walking" ? "#10b981" : segMode === "riding" ? "#8b5cf6" : "#0b91d8";
  var lines = [];

  var main = new AMap.Polyline({
    path: [[from.lng, from.lat], [to.lng, to.lat]],
    strokeColor: routeColor,
    strokeWeight: 3.2,
    strokeOpacity: 0.85,
    lineJoin: "round", lineCap: "round",
    strokeStyle: "dashed",
    strokeDasharray: [18, 7],
    showDir: false
  });
  main.setMap(state.map);
  lines.push(main);

  segmentPolylines[segmentIndex] = lines;
  routePolylines = routePolylines.concat(lines);
}

function updateRouteInfoSummary() {
  var summary = routeSummary(state.pinnedPlaces);
  var time = summary.seconds ? " · 预计耗时 <strong>" + formatDuration(summary.seconds) + "</strong>" : "";
  ui.routeInfo.innerHTML = summary.distanceLabel + "约 <strong>" + summary.totalKm.toFixed(1) +
    "</strong> km" + time + " · 共 <strong>" + state.pinnedPlaces.length + "</strong> 个地点";
}

export function optimizeRoute() {
  if (state.pinnedPlaces.length < 2) {
    setStatus("至少需要 2 个地点才能规划路径。");
    return;
  }
  displayRoute(state.pinnedPlaces);
  setStatus("路径已生成（按当前地点顺序）。");
}
