import { createMap } from "./map-style.js";
import { state, ui, syncRouteActions } from "./state.js";
import { applyCityInputs, setStatus, syncStats, renderPinnedPlaces } from "./view.js";
import { bindPanel } from "./panel.js";
import { resetSearch, positionPendingPanel, addPinFromMapPoint, restoreDraft } from "./places.js";
import { loadDraft } from "./itinerary.js";
import { bindEvents } from "./events.js";
import { bindModes } from "./modes.js";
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
      const draft = loadDraft();
      if (draft) state.currentCity = draft.city;
      if (!state.map) {
        const single = draft?.places.length === 1 && draft.places[0];
        state.map = await createMap(AMapRef, {
          zoom: single ? 13 : 11,
          center: single ? [single.lng, single.lat] : state.currentCity.center,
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
      applyCityInputs(state.currentCity);
      setStatus("");
      if (draft) restoreDraft(draft);
      else syncStats();
      controls.forEach(function (control) { control.disabled = false; });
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
bindModes();
renderPinnedPlaces();
ui.retry.addEventListener("click", bootstrapMap);
bootstrapMap();
