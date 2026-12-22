import { state, ui } from "./state.js";

export function applyCityInputs(city) {
  var cityName = city && city.label ? city.label : "";
  ui.cityInput.value = cityName;
}

export function setStatus(message) {
  ui.status.textContent = message;
}

export function syncStats() {
  var city = state.currentCity;
  ui.statCity.textContent = city.label;
  ui.statPins.textContent = String(state.pinnedPlaces.length);
}

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderSearchResults(list) {
  if (!list.length) {
    ui.resultsList.innerHTML = "<li class='city-spots-item'><div class='city-spots-item__meta'><strong>未找到地点</strong><span>请尝试更换关键词。</span></div></li>";
    return;
  }

  ui.resultsList.innerHTML = list
    .map(function (poi, index) {
      var name = escapeHtml(poi.name || "未命名地点");
      var address = escapeHtml(poi.address || poi.district || "无详细地址");
      return "<li class='city-spots-item'>" +
        "<div class='city-spots-item__meta'><strong>" + name + "</strong><span>" + address + "</span></div>" +
        "<button class='city-spots-btn city-spots-btn--ghost' type='button' data-result-index='" + index + "'>添加</button>" +
      "</li>";
    })
    .join("");
}

export function renderPinnedPlaces() {
  const { pinnedPlaces, isRouteActive, transportMode } = state;
  if (!pinnedPlaces.length) {
    ui.pinnedList.innerHTML = "<li class='city-spots-item'><div class='city-spots-item__meta'><strong>暂无地点</strong><span>可通过搜索或地图点选添加。</span></div></li>";
    return;
  }

  ui.pinnedList.innerHTML = pinnedPlaces
    .map(function (place, index) {
      var name = escapeHtml(place.name || "未命名地点");
      var coords = escapeHtml(place.address || (place.lng.toFixed(6) + ", " + place.lat.toFixed(6)));
      var itemClass = isRouteActive ? "city-spots-item city-spots-item--routed" : "city-spots-item";
      var seqBadge = "";
      if (isRouteActive) {
        var seqClass = "city-spots-seq-badge";
        if (index === 0) { seqClass += " city-spots-seq-badge--start"; }
        else if (index === pinnedPlaces.length - 1) { seqClass += " city-spots-seq-badge--end"; }
        seqBadge = "<span class='" + seqClass + "'>" + (index + 1) + "</span>";
      }

      // Segment traffic info (for active route, all except the last item)
      var trafficHtml = "";
      if (isRouteActive && index < pinnedPlaces.length - 1) {
        var nextName = escapeHtml(pinnedPlaces[index + 1].name || "下一站");
        var segMode = place.segmentMode || transportMode;
        var drivingSel = segMode === "driving" ? " sel" : "";
        var walkingSel = segMode === "walking" ? " sel" : "";
        var ridingSel = segMode === "riding" ? " sel" : "";

        var infoText = "";
        if (place.segmentTraffic) {
          infoText = "→ " + nextName + "&nbsp;&nbsp;<strong>" + place.segmentTraffic + "</strong>";
        } else if (place.segmentTrafficLoading) {
          infoText = "→ " + nextName + "&nbsp;&nbsp;查询中...";
        } else {
          infoText = "→ " + nextName;
        }

        trafficHtml = "<div class='city-spots-item__traffic'>" +
          infoText +
          "<span class='city-spots-seg-mode'>" +
            "<button class='city-spots-seg-btn" + drivingSel + "' data-sid='" + index + "' data-mode='driving'>🚗</button>" +
            "<button class='city-spots-seg-btn" + walkingSel + "' data-sid='" + index + "' data-mode='walking'>🚶</button>" +
            "<button class='city-spots-seg-btn" + ridingSel + "' data-sid='" + index + "' data-mode='riding'>🚴</button>" +
          "</span>" +
        "</div>";
      }

      return "<li class='" + itemClass + "' data-pin-item-index='" + index + "' draggable='true'>" +
        "<div style='min-width:0;flex:1;'>" +
          "<div style='display:flex;align-items:center;gap:0.55rem;'>" +
            seqBadge +
            "<div class='city-spots-item__meta' style='flex:1;'><strong>" + name + "</strong><span>" + coords + "</span></div>" +
            "<div style='display:flex;align-items:center;gap:0.4rem;flex-shrink:0;'>" +
              "<button class='city-spots-btn city-spots-btn--ghost' type='button' data-pin-index='" + index + "' data-action='delete'>删除</button>" +
            "</div>" +
          "</div>" +
          trafficHtml +
        "</div>" +
      "</li>";
    })
    .join("");
}
