import { state, ui, cityCatalog } from "./state.js";
import { applyCityInputs, setStatus, syncStats, renderPinnedPlaces } from "./view.js";
import { positionPendingPanel, addPinFromMapPoint } from "./places.js";
import { bindEvents } from "./events.js";
import { loadMap } from "./services.js";

function bootstrapMap() {
  ui.retry.hidden = true;
  var controls = [ui.cityInput, ui.keywordInput, ui.applyCityButton, ui.searchButton,
    ui.clearPinsButton, ui.optimizeRouteButton, ui.exportRouteImageButton];
  controls.forEach(function (control) { control.disabled = true; });
  setStatus("正在加载地图服务…");

  loadMap()
    .then(function (AMapRef) {
      if (!state.map) {
        state.map = new AMapRef.Map("city-spots-map", {
          zoom: 11,
          center: cityCatalog.beijing.center,
          viewMode: "2D"
        });
      }

      state.geocoder = new AMapRef.Geocoder({ extensions: "all" });
      state.placeSearch = new AMapRef.PlaceSearch({
        city: state.currentCity.searchCity,
        citylimit: true,
        pageSize: 20,
        pageIndex: 1,
        map: null,
        panel: null,
        autoFitView: false
      });

      if (typeof AMapRef.Driving === "function") {
        state.driving = new AMapRef.Driving({
          policy: AMapRef.DrivingPolicy.LEAST_TIME,
          map: null
        });
      }
      if (typeof AMapRef.Walking === "function") {
        state.walking = new AMapRef.Walking({ map: null });
      }
      if (typeof AMapRef.Riding === "function") {
        state.riding = new AMapRef.Riding({ map: null });
      }

      state.map.off("click");
      state.map.off("mapmove", positionPendingPanel);
      state.map.off("zoomchange", positionPendingPanel);
      state.map.on("click", function (event) {
        if (!ui.applyCityButton.disabled) addPinFromMapPoint(event.lnglat);
      });
      state.map.on("mapmove", positionPendingPanel);
      state.map.on("zoomchange", positionPendingPanel);

      renderPinnedPlaces();
      syncStats();
      applyCityInputs(state.currentCity);
      controls.forEach(function (control) { control.disabled = false; });
      setStatus("地图已就绪，点击地图选择地点。");
    })
    .catch(function () {
      ui.retry.hidden = false;
      setStatus("地图加载失败，请检查网络后重试。");
    });
}

bindEvents();
renderPinnedPlaces();
ui.retry.addEventListener("click", bootstrapMap);
bootstrapMap();
