import { createMap } from "./map-style.js";
import { state, ui, cityCatalog, syncRouteActions } from "./state.js";
import { applyCityInputs, setStatus, syncStats, renderPinnedPlaces } from "./view.js";
import { bindPanel } from "./panel.js";
import { resetSearch, positionPendingPanel, addPinFromMapPoint } from "./places.js";
import { bindEvents } from "./events.js";
import { loadMap } from "./services.js";

function bootstrapMap() {
  ui.retry.hidden = true;
  state.ready = false;
  syncRouteActions();
  var controls = [ui.cityInput, ui.keywordInput, ui.applyCityButton, ui.searchButton];
  controls.forEach(function (control) { control.disabled = true; });
  setStatus("正在加载地图服务…");

  loadMap()
    .then(async function (AMapRef) {
      if (!state.map) {
        state.map = await createMap(AMapRef, {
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

      state.ready = true;
      renderPinnedPlaces();
      syncStats();
      applyCityInputs(state.currentCity);
      controls.forEach(function (control) { control.disabled = false; });
      setStatus("");
    })
    .catch(function () {
      ui.retry.hidden = false;
      setStatus(["localhost", "127.0.0.1"].includes(location.hostname)
        ? "地图未加载，请检查本地密钥和域名授权。"
        : "地图未加载，请检查网络后重试。");
    });
}

bindPanel(resetSearch, positionPendingPanel);
bindEvents();
renderPinnedPlaces();
ui.retry.addEventListener("click", bootstrapMap);
bootstrapMap();
