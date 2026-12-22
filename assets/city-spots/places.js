import { state, ui } from "./state.js";
import { syncStats, renderPinnedPlaces, setStatus, escapeHtml, renderSearchResults } from "./view.js";
import { clearRouteDisplay } from "./directions.js";

var infoWindow = null;
var pendingSelection = null;
var pendingMarker = null;
var searchVersion = 0;

export function clearAllPins() {
  state.markers.forEach(function (marker) {
    marker.setMap(null);
  });
  state.markers = [];
  state.pinnedPlaces = [];
  clearRouteDisplay();
  renderPinnedPlaces();
  syncStats();
}

export function clearPendingSelection() {
  pendingSelection = null;
  if (pendingMarker) {
    pendingMarker.setMap(null);
  }
  pendingMarker = null;
  ui.pendingPointPanel.classList.add("is-hidden");
}

function getPixelFromLngLat(lng, lat) {
  if (!state.map || typeof state.map.lngLatToContainer !== "function") {
    return null;
  }

  var pixel = state.map.lngLatToContainer([lng, lat]);
  if (!pixel) {
    return null;
  }

  var x = Number(pixel.x != null ? pixel.x : (typeof pixel.getX === "function" ? pixel.getX() : NaN));
  var y = Number(pixel.y != null ? pixel.y : (typeof pixel.getY === "function" ? pixel.getY() : NaN));
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  return { x: x, y: y };
}

export function positionPendingPanel() {
  if (!pendingSelection || !state.map) {
    return;
  }

  var pixel = getPixelFromLngLat(pendingSelection.lng, pendingSelection.lat);
  if (!pixel) {
    return;
  }

  var mapContainer = state.map.getContainer ? state.map.getContainer() : document.getElementById("city-spots-map");
  if (!mapContainer) {
    return;
  }

  var panel = ui.pendingPointPanel;
  var panelWidth = panel.offsetWidth || 320;
  var panelHeight = panel.offsetHeight || 64;
  var containerWidth = mapContainer.clientWidth;
  var containerHeight = mapContainer.clientHeight;
  var edgeGap = 12;
  var markerGap = 16;

  var left = pixel.x + markerGap;
  var top = pixel.y - panelHeight - markerGap;

  if (top < edgeGap) {
    top = pixel.y + markerGap;
  }

  if (left + panelWidth > containerWidth - edgeGap) {
    left = pixel.x - panelWidth - markerGap;
  }

  left = Math.max(edgeGap, Math.min(left, containerWidth - panelWidth - edgeGap));
  top = Math.max(edgeGap, Math.min(top, containerHeight - panelHeight - edgeGap));

  panel.style.left = left + "px";
  panel.style.top = top + "px";
}

function showPendingSelection() {
  if (!pendingSelection) {
    clearPendingSelection();
    return;
  }

  ui.pendingPointName.textContent = pendingSelection.name;
  ui.pendingPointAddress.textContent = pendingSelection.address;
  ui.pendingPointPanel.classList.remove("is-hidden");
  requestAnimationFrame(positionPendingPanel);
}

export function confirmPendingSelection() {
  if (!pendingSelection) {
    return;
  }

  addPin(
    pendingSelection.name,
    pendingSelection.address,
    pendingSelection.lng,
    pendingSelection.lat
  );
  clearPendingSelection();
}

function makeMarkerPin() {
  return "<div style='" +
    "width:24px;height:24px;" +
    "display:flex;align-items:center;justify-content:center;" +
    "background:linear-gradient(135deg,#0b91d8,#0978c0);" +
    "border-radius:999px 999px 999px 4px;" +
    "transform:rotate(-45deg);" +
    "box-shadow:0 4px 16px rgba(11,145,216,0.4), 0 1px 3px rgba(0,0,0,0.15);" +
    "border:2.5px solid #fff;" +
    "'>" +
    "<span style='transform:rotate(45deg);width:7px;height:7px;border-radius:999px;background:#fff;opacity:0.9;'></span>" +
  "</div>";
}

function addPin(name, address, lng, lat) {
  if (!state.map) {
    return;
  }

  var duplicate = state.pinnedPlaces.some(function (place) {
    return Math.abs(place.lng - lng) < 0.00001 && Math.abs(place.lat - lat) < 0.00001;
  });
  if (duplicate) {
    setStatus("该地点已在列表中。");
    return;
  }

  var marker = new AMap.Marker({
    position: [lng, lat],
    title: name,
    map: state.map,
    zIndex: 120,
    offset: new AMap.Pixel(-12, -12),
    content: makeMarkerPin()
  });

  state.markers.push(marker);
  state.pinnedPlaces.push({
    name: name || "未命名地点",
    address: address || "",
    lng: lng,
    lat: lat,
    marker: marker
  });

  marker.on("click", function () {
    var content = "<div style='font-size:13px;line-height:1.5;'>" +
      "<strong>" + escapeHtml(name || "未命名地点") + "</strong><br/>" +
      "<span>" + escapeHtml(address || state.currentCity.label) + "</span>" +
      "</div>";
    if (!infoWindow) {
      infoWindow = new AMap.InfoWindow({ offset: new AMap.Pixel(0, -20) });
    }
    infoWindow.setContent(content);
    infoWindow.open(state.map, marker.getPosition());
  });

  state.map.setCenter([lng, lat]);
  state.map.setZoom(13);
  if (state.isRouteActive) {
    // New pin invalidates previous segment data; clear route
    clearRouteDisplay();
  }
  renderPinnedPlaces();
  syncStats();
  setStatus("已添加地点：" + (name || "未命名地点"));
}

export function addPinFromPoi(poi) {
  if (!poi || !poi.location) {
    return;
  }

  var lng = Number(poi.location.lng);
  var lat = Number(poi.location.lat);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
    return;
  }

  addPin(poi.name || "未命名地点", poi.address || poi.district || state.currentCity.label, lng, lat);
}

export function addPinFromMapPoint(lnglat) {
  if (!lnglat) {
    return;
  }

  var lng = Number(lnglat.lng != null ? lnglat.lng : lnglat[0]);
  var lat = Number(lnglat.lat != null ? lnglat.lat : lnglat[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
    return;
  }

  clearPendingSelection();

  pendingMarker = new AMap.Marker({
    position: [lng, lat],
    map: state.map,
    zIndex: 250,
    offset: new AMap.Pixel(-12, -12),
    content: "<div style='" +
      "width:24px;height:24px;" +
      "display:flex;align-items:center;justify-content:center;" +
      "background:linear-gradient(135deg,#e8950a,#d87a06);" +
      "border-radius:999px 999px 999px 4px;" +
      "transform:rotate(-45deg);" +
      "box-shadow:0 4px 16px rgba(232,149,10,0.45), 0 1px 3px rgba(0,0,0,0.15);" +
      "border:2.5px solid #fff;" +
      "animation:cs-pulse 0.9s ease-in-out infinite;" +
      "'>" +
      "<span style='transform:rotate(45deg);width:7px;height:7px;border-radius:999px;background:#fff;opacity:0.9;'></span>" +
    "</div>",
    title: "待确认点位"
  });

  var fallbackName = "地图点位";
  var fallbackAddress = state.currentCity.label + " · " + lng.toFixed(5) + ", " + lat.toFixed(5);

  pendingSelection = {
    name: fallbackName,
    address: fallbackAddress,
    lng: lng,
    lat: lat
  };
  showPendingSelection();
  setStatus("已选中点位，请点击 √ 确认或 × 取消。");

  if (state.geocoder && typeof state.geocoder.getAddress === "function") {
    state.geocoder.getAddress([lng, lat], function (status, result) {
      if (!pendingSelection || Math.abs(pendingSelection.lng - lng) > 0.00001 || Math.abs(pendingSelection.lat - lat) > 0.00001) {
        return;
      }

      var name = fallbackName;
      var address = fallbackAddress;

      if (status === "complete" && result && result.regeocode) {
        address = result.regeocode.formattedAddress || address;
        if (result.regeocode.pois && result.regeocode.pois.length) {
          name = result.regeocode.pois[0].name || name;
          address = result.regeocode.pois[0].address || address;
        }
      }

      pendingSelection.name = name;
      pendingSelection.address = address;
      showPendingSelection();
    });
    return;
  }
}

export function resetSearch() {
  searchVersion++;
  state.results = [];
  ui.resultsList.replaceChildren();
}

export function searchPlaces() {
  if (!state.map || !state.placeSearch) {
    setStatus("地图尚未就绪。");
    return;
  }

  resetSearch();
  var version = searchVersion;
  var keyword = (ui.keywordInput.value || "").trim();
  if (!keyword) {
    setStatus("请先输入关键词。");
    return;
  }

  var city = state.currentCity;
  setStatus("正在“" + city.label + "”搜索“" + keyword + "”...");
  state.placeSearch.setCity(city.searchCity);
  state.placeSearch.search(keyword, function (status, result) {
    if (version !== searchVersion) return;
    if (status !== "complete" || !result || !result.poiList || !Array.isArray(result.poiList.pois)) {
      renderSearchResults([]);
      setStatus("未找到相关地点。");
      return;
    }

    state.results = result.poiList.pois.filter(function (poi) {
      return poi && poi.location && Number.isFinite(Number(poi.location.lng)) && Number.isFinite(Number(poi.location.lat));
    });

    renderSearchResults(state.results);
    setStatus("在" + city.label + "找到 " + state.results.length + " 个地点。");
  });
}
