import { state, ui } from "./state.js";
import { escapeHtml, setStatus } from "./view.js";
import { formatDuration, routeSummary } from "./route.mjs";
import { loadHtml2Canvas } from "./services.js";

function buildPosterHtml() {
  var city = escapeHtml(state.currentCity.label);
  var summary = routeSummary(state.pinnedPlaces);
  var now = new Date();
  var dateText = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  var kmText = summary.totalKm > 0 ? summary.totalKm.toFixed(1) + " km" : "--";
  var timeText = formatDuration(summary.seconds);

  var placesHtml = state.pinnedPlaces.map(function (place, idx) {
    var name = escapeHtml(place.name || "未命名地点");
    var address = escapeHtml(place.address || (place.lng.toFixed(6) + ", " + place.lat.toFixed(6)));
    return "<li>" +
      "<span class='city-spots-export-idx'>" + (idx + 1) + "</span>" +
      "<div>" +
        "<p class='city-spots-export-name'>" + name + "</p>" +
        "<p class='city-spots-export-address'>" + address + "</p>" +
      "</div>" +
    "</li>";
  }).join("");

  var segHtml = [];
  for (var i = 0; i < state.pinnedPlaces.length - 1; i++) {
    var from = escapeHtml(state.pinnedPlaces[i].name || ("地点" + (i + 1)));
    var to = escapeHtml(state.pinnedPlaces[i + 1].name || ("地点" + (i + 2)));
    var rawTraffic = state.pinnedPlaces[i].segmentTraffic || "";
    var traffic = rawTraffic.replace(/🚗|🚶|🚴/g, "").replace(/\s+/g, " ").trim();
    if (!traffic) { traffic = "数据待补充"; }
    segHtml.push("<li>" +
      "<p class='city-spots-export-seg-title'>第" + (i + 1) + "段 · " + from + " 至 " + to + "</p>" +
      "<p class='city-spots-export-seg-meta'>通行信息：" + escapeHtml(traffic) + "</p>" +
    "</li>");
  }

  return "<div class='city-spots-export-head'>" +
      "<div>" +
        "<h3 class='city-spots-export-title'>出行路线方案</h3>" +
        "<p class='city-spots-export-subtitle'>" + city + " · 按当前路线顺序生成</p>" +
      "</div>" +
      "<span class='city-spots-export-badge'>ROUTE BRIEF</span>" +
    "</div>" +
    "<div class='city-spots-export-summary'>" +
      "<div class='city-spots-export-metric'><label>" + summary.distanceLabel + "</label><strong>" + kmText + "</strong></div>" +
      "<div class='city-spots-export-metric'><label>预计总耗时</label><strong>" + timeText + "</strong></div>" +
      "<div class='city-spots-export-metric'><label>停靠点数量</label><strong>" + state.pinnedPlaces.length + " 个</strong></div>" +
    "</div>" +
    "<div class='city-spots-export-panel'>" +
      "<h4>站点顺序（含起终点）</h4>" +
      "<ul class='city-spots-export-places'>" + placesHtml + "</ul>" +
    "</div>" +
    "<div class='city-spots-export-panel'>" +
      "<h4>分段通行摘要</h4>" +
      "<ul class='city-spots-export-segments'>" + segHtml.join("") + "</ul>" +
    "</div>" +
    "<div class='city-spots-export-foot'>" +
      "<span>生成日期：" + dateText + "</span>" +
      "<span>数据来源：高德路线服务（实时计算）</span>" +
    "</div>";
}

export function exportRoutePoster() {
  if (!state.isRouteActive || state.pinnedPlaces.length < 2) {
    setStatus("请先生成路线，再导出路线。");
    return;
  }

  if (state.pinnedPlaces.some(place => place.segmentTrafficLoading)) {
    setStatus("正在计算路段信息，请稍后再导出。");
    return;
  }
  const poster = buildPosterHtml();
  ui.exportRouteImageButton.disabled = true;
  ui.exportRouteImageButton.classList.add("is-loading");
  setStatus("正在生成路线图片...");

  loadHtml2Canvas()
    .then(function (html2canvasRef) {
      ui.routePoster.innerHTML = poster;
      return html2canvasRef(ui.routePoster, {
        backgroundColor: null,
        useCORS: true,
        scale: 2
      });
    })
    .then(function (canvas) {
      var city = state.currentCity.label;
      var now = new Date();
      var stamp = now.getFullYear() + String(now.getMonth() + 1).padStart(2, "0") + String(now.getDate()).padStart(2, "0") + "-" + String(now.getHours()).padStart(2, "0") + String(now.getMinutes()).padStart(2, "0");
      var fileName = "路线清单-" + city + "-" + stamp + ".png";
      var link = document.createElement("a");
      link.download = fileName;
      link.href = canvas.toDataURL("image/png");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setStatus("路径图片已导出，可在手机查看。");
    })
    .catch(function (err) {
      setStatus(err && err.message ? err.message : "导出路线失败，请重试。");
    })
    .finally(function () {
      ui.exportRouteImageButton.disabled = false;
      ui.exportRouteImageButton.classList.remove("is-loading");
    });
}
