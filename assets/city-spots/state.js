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
  applyCityButton: document.getElementById("apply-city"),
  keywordInput: document.getElementById("poi-keyword"),
  searchButton: document.getElementById("search-poi"),
  resultsList: document.getElementById("search-results"),
  pinnedList: document.getElementById("pinned-places"),
  clearPinsButton: document.getElementById("clear-pins"),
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
  routePoster: document.getElementById("route-poster")
};

// Only values shared across map, places, directions and view live here.
// Pending markers and request versions stay with the operation that owns them.
export const state = {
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
  markers: [],
  pinnedPlaces: [],
  results: [],
  isRouteActive: false,
  transportMode: "driving"
};
