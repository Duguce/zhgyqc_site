import { state, ui } from "./state.js";
import { syncStats, renderPinnedPlaces, setStatus, escapeHtml, renderSearchResults } from "./view.js";
import { markerContent } from "./map-style.js";
import { clearRouteDisplay, optimizeRoute } from "./directions.js";
import { saveDraft } from "./itinerary.js";
import { fitPlaces } from "./panel.js";

var infoWindow = null;
var pendingSelection = null;
var pendingMarker = null;
let searchTimer;
const searching = "正在搜索地点…";

let cleared = null;
let undoTimer;

function dismissUndo() {
  clearTimeout(undoTimer);
  cleared = null;
  ui.undoNotice.hidden = true;
}

export function showPlanMarkers(show) {
  infoWindow?.close();
  state.pinnedPlaces.forEach(place => place.marker.setMap(show ? state.map : null));
}

export function commitPlaces() {
  state.cancelLocation?.();
  if (state.pinnedPlaces.length < 2) state.loop = false;
  if (state.isRouteActive) clearRouteDisplay();
  saveDraft(state);
  renderPinnedPlaces();
  syncStats();
}

export function clearAllPins(allowUndo = false) {
  dismissUndo();
  if (allowUndo && state.pinnedPlaces.length) {
    cleared = { places: state.pinnedPlaces, active: state.isRouteActive, loop: state.loop };
    ui.undoNotice.hidden = false;
    undoTimer = setTimeout(dismissUndo, 8000);
  }
  infoWindow?.close();
  state.pinnedPlaces.forEach(place => place.marker.setMap(null));
  state.pinnedPlaces = [];
  commitPlaces();
}

export function undoClear() {
  if (!cleared || state.switchingCity) return;
  const { places, active, loop } = cleared;
  state.loop = loop;
  dismissUndo();
  places.forEach(place => place.marker.setMap(state.map));
  resumePlaces(places, active);
  saveDraft(state);
}

export function restoreDraft({ places, transportMode, isRouteActive, loop = false }) {
  state.loop = loop;
  state.transportMode = transportMode;
  places.forEach(attachMarker);
  resumePlaces(places, isRouteActive);
  // Show all the stops while fresh directions are loading. The final fit also
  // accounts for detours. A single stop is already centered at map creation.
  if (places.length > 1) fitPlaces(true);
  if (places.some(place => place.segmentTrafficLoading)) {
    setStatus("已恢复 " + places.length + " 个地点，正在更新路线…");
  }
}

function resumePlaces(places, active) {
  state.pinnedPlaces = places;
  syncStats();
  if (active) optimizeRoute();
  else {
    renderPinnedPlaces();
    setStatus("已恢复 " + places.length + " 个地点。");
  }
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

export function addPin(name, address, lng, lat) {
  if (state.mode !== "plan") {
    state.addOrigin({ name: name || "地图点位", address: String(address || ""), lng, lat });
    return;
  }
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

  const place = { name: name || "未命名地点", address: address || "", lng, lat };
  attachMarker(place, state.pinnedPlaces.length);
  dismissUndo();
  state.pinnedPlaces.push(place);
  state.map.setCenter([lng, lat]);
  state.map.setZoom(13);
  commitPlaces();
  setStatus("已添加地点：" + place.name);
}

function attachMarker(place, index) {
  const { name, address, lng, lat } = place;
  const marker = new AMap.Marker({
    position: [lng, lat],
    title: name,
    map: state.map,
    zIndex: 120,
    offset: new AMap.Pixel(-14, -14),
    content: markerContent(index + 1)
  });
  place.marker = marker;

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

  state.cancelLocation?.();
  clearPendingSelection();

  pendingMarker = new AMap.Marker({
    position: [lng, lat],
    map: state.map,
    zIndex: 250,
    offset: new AMap.Pixel(-14, -14),
    content: markerContent(),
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
  setStatus("已选中地点，请确认是否添加。");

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
  if (searchTimer != null) {
    clearTimeout(searchTimer);
    searchTimer = null;
    ui.searchButton.removeAttribute("aria-busy");
    if (ui.status.textContent === searching) setStatus("");
  }
  state.results = [];
  ui.resultsList.replaceChildren();
}

export function searchPlaces() {
  if (!state.ready || state.switchingCity) return;
  resetSearch();
  const keyword = ui.keywordInput.value.trim();
  if (!keyword) {
    setStatus("请先输入关键词。");
    return;
  }

  const city = state.currentCity;
  const timer = setTimeout(() => finish("timeout"), 12000);
  searchTimer = timer;
  ui.searchButton.setAttribute("aria-busy", "true");
  setStatus(searching);

  function finish(status, result) {
    if (timer !== searchTimer) return;
    clearTimeout(timer);
    searchTimer = null;
    ui.searchButton.removeAttribute("aria-busy");
    if (status === "error" && [result, result?.info, result?.infocode].some(
      code => code === "INVALID_USER_DOMAIN" || String(code) === "10006"
    )) {
      setStatus("当前域名未获地图服务授权。");
      return;
    }
    if (status === "timeout" || status === "error") {
      setStatus(status === "timeout" ? "地点搜索超时，请重试。" : "地点搜索失败，请重试。");
      return;
    }
    const pois = result?.poiList?.pois;
    state.results = status === "complete" && Array.isArray(pois) ? pois.filter(poi => {
      const location = poi?.location;
      return location?.lng != null && location.lat != null &&
        Math.abs(location.lng) <= 180 && Math.abs(location.lat) <= 90;
    }) : [];

    renderSearchResults(state.results);
    setStatus(state.results.length ? "在" + city.label + "找到 " + state.results.length + " 个地点。" :
      "未找到相关地点。");
  }

  try {
    state.placeSearch.setCity(city.searchCity);
    state.placeSearch.search(keyword, finish);
  } catch {
    finish("error");
  }
}
