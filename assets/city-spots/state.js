import { routeProgress } from "./route.mjs";

export const cityCatalog = {
  beijing: { label: "北京", searchCity: "北京", center: [116.407394, 39.904211] },
  shanghai: { label: "上海", searchCity: "上海", center: [121.473701, 31.230416] },
  guangzhou: { label: "广州", searchCity: "广州", center: [113.264385, 23.129112] },
  shenzhen: { label: "深圳", searchCity: "深圳", center: [114.057868, 22.543099] },
  hangzhou: { label: "杭州", searchCity: "杭州", center: [120.15507, 30.274084] },
  chengdu: { label: "成都", searchCity: "成都", center: [104.066541, 30.572269] },
  nanjing: { label: "南京", searchCity: "南京", center: [118.796877, 32.060255] },
  wuhan: { label: "武汉", searchCity: "武汉", center: [114.305393, 30.593099] }
};

export const ui = {
  cityInput: document.getElementById("city-input"),
  chooseCityButton: document.getElementById("choose-city"),
  applyCityButton: document.getElementById("apply-city"),
  keywordInput: document.getElementById("poi-keyword"),
  searchButton: document.getElementById("search-poi"),
  resultsList: document.getElementById("search-results"),
  pinnedList: document.getElementById("pinned-places"),
  clearPinsButton: document.getElementById("clear-pins"),
  undoNotice: document.getElementById("undo-notice"),
  undoClearButton: document.getElementById("undo-clear"),
  retry: document.getElementById("retry-map"),
  status: document.getElementById("map-status"),
  statCity: document.getElementById("stat-city"),
  statPins: document.getElementById("stat-pins"),
  pendingPointPanel: document.getElementById("pending-point-panel"),
  pendingPointName: document.getElementById("pending-point-name"),
  pendingPointAddress: document.getElementById("pending-point-address"),
  confirmPointButton: document.getElementById("confirm-point"),
  cancelPointButton: document.getElementById("cancel-point"),
  optimizeRouteButton: document.getElementById("optimize-route"),
  exportRouteImageButton: document.getElementById("export-route-image"),
  routeInfo: document.getElementById("route-info"),
  routeMode: document.getElementById("route-mode"),
  loop: document.getElementById("plan-loop"),
  duration: document.getElementById("plan-duration"),
  sort: document.getElementById("plan-sort")
};

// Only values shared across map, places, directions and view live here.
// Pending markers and request versions stay with the operation that owns them.
export const state = {
  mode: "plan",
  ready: false,
  switchingCity: false,
  exporting: false,
  map: null,
  placeSearch: null,
  geocoder: null,
  driving: null,
  walking: null,
  riding: null,
  currentCity: {
    key: "beijing",
    label: cityCatalog.beijing.label,
    searchCity: cityCatalog.beijing.searchCity,
    center: cityCatalog.beijing.center
  },
  pinnedPlaces: [],
  loop: false,
  orderUndo: null,
  results: [],
  isRouteActive: false,
  transportMode: "driving"
};

export function canExportRoute() {
  return state.ready && !state.switchingCity && !state.exporting &&
    state.isRouteActive && routeProgress(state.pinnedPlaces, state.loop).complete;
}

export function syncRouteActions() {
  const blocked = !state.ready || state.switchingCity;
  const progress = routeProgress(state.pinnedPlaces, state.loop);
  const pending = state.isRouteActive && progress.loading > 0;
  ui.chooseCityButton.disabled = blocked;
  document.getElementById("locate").disabled = blocked;
  for (const button of document.querySelectorAll(".city-modes button")) button.disabled = blocked;
  ui.clearPinsButton.disabled = blocked || !state.pinnedPlaces.length;
  ui.undoClearButton.disabled = blocked;
  ui.optimizeRouteButton.disabled = blocked || state.pinnedPlaces.length < 2 || pending;
  document.getElementById("plan-label").textContent = pending ? "规划中…" : state.isRouteActive ? "重新生成" : "生成路线";
  ui.optimizeRouteButton.setAttribute("aria-busy", String(pending));
  const planned = state.isRouteActive && progress.complete;
  ui.optimizeRouteButton.classList.toggle("primary", !planned);
  ui.exportRouteImageButton.classList.toggle("primary", planned);
  ui.exportRouteImageButton.disabled = !canExportRoute();
}
