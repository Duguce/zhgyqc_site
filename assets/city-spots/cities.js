import { state, ui, cityCatalog } from "./state.js";
import { applyCityInputs, setStatus, syncStats } from "./view.js";
import { resetSearch, clearAllPins, clearPendingSelection } from "./places.js";

var citySwitchToken = 0;

function cloneCityFromCatalog(key) {
  var city = cityCatalog[key] || cityCatalog.beijing;
  return {
    key: key,
    label: city.label,
    searchCity: city.searchCity,
    center: city.center
  };
}

function findCatalogKeyByLabel(label) {
  var cityName = (label || "").trim();
  return Object.keys(cityCatalog).find(function (key) {
    return cityCatalog[key].label === cityName;
  }) || null;
}

function setCitySwitching(isBusy, cityName) {
  ui.cityInput.disabled = isBusy;
  ui.applyCityButton.disabled = isBusy;
  ui.searchButton.disabled = isBusy;
  ui.keywordInput.disabled = isBusy;

  if (isBusy) {
    resetSearch();
    ui.applyCityButton.classList.add("is-loading");
    ui.applyCityButton.textContent = "切换中...";
    setStatus("正在切换到" + cityName + "...");
  } else {
    ui.applyCityButton.classList.remove("is-loading");
    ui.applyCityButton.textContent = "切换城市";
  }
}

function moveToCity(cityKey) {
  var nextCity = cloneCityFromCatalog(cityKey in cityCatalog ? cityKey : "beijing");
  var localSwitchToken = citySwitchToken + 1;
  citySwitchToken = localSwitchToken;
  state.currentCity = nextCity;

  clearPendingSelection();
  applyCityInputs(nextCity);
  setCitySwitching(true, nextCity.label);

  var finished = false;
  function finalizeSwitch() {
    if (finished || localSwitchToken !== citySwitchToken || !state.map) {
      return;
    }

    finished = true;
    if (typeof state.map.setZoomAndCenter === "function") {
      state.map.setZoomAndCenter(11, nextCity.center);
    } else {
      state.map.setCenter(nextCity.center);
      state.map.setZoom(11);
    }

    if (state.placeSearch) {
      state.placeSearch.setCity(nextCity.searchCity);
    }

    clearAllPins();
    syncStats();
    setCitySwitching(false);
    setStatus("已切换到" + nextCity.label + "，已清空当前点位。");
  }

  if (!state.map) {
    syncStats();
    setCitySwitching(false);
    return;
  }

  if (typeof state.map.setCity === "function" && state.map.setCity.length >= 2) {
    state.map.setCity(nextCity.searchCity, finalizeSwitch);
    setTimeout(finalizeSwitch, 420);
  } else {
    state.map.setCity(nextCity.searchCity);
    requestAnimationFrame(finalizeSwitch);
  }
}

export function moveToCustomCity(cityName) {
  var name = (cityName || "").trim();
  if (!name) {
    setStatus("请输入城市名称。");
    return;
  }

  var matchedKey = findCatalogKeyByLabel(name);
  if (matchedKey) {
    moveToCity(matchedKey);
    return;
  }

  if (!state.geocoder || typeof state.geocoder.getLocation !== "function") {
    setStatus("地图服务尚未就绪，请稍后再试。");
    return;
  }

  clearPendingSelection();
  setCitySwitching(true, name);

  state.geocoder.getLocation(name, function (status, result) {
    if (status !== "complete" || !result || !result.geocodes || !result.geocodes.length) {
      setCitySwitching(false);
      setStatus("未能识别该城市，请检查输入。");
      return;
    }

    var location = result.geocodes[0].location;
    var lng = Number(location && location.lng);
    var lat = Number(location && location.lat);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      setCitySwitching(false);
      setStatus("城市定位结果无效，请重试。");
      return;
    }

    state.currentCity = {
      key: null,
      label: name,
      searchCity: name,
      center: [lng, lat]
    };

    if (state.map) {
      state.map.setCity(name);
      if (typeof state.map.setZoomAndCenter === "function") {
        state.map.setZoomAndCenter(11, [lng, lat]);
      } else {
        state.map.setCenter([lng, lat]);
        state.map.setZoom(11);
      }
    }

    if (state.placeSearch) {
      state.placeSearch.setCity(name);
    }

    clearAllPins();
    syncStats();
    applyCityInputs(state.currentCity);
    setCitySwitching(false);
    setStatus("已切换到" + name + "，已清空当前点位。");
  });
}
