import { state, ui, cityCatalog, syncRouteActions } from "./state.js";
import { applyCityInputs, setStatus } from "./view.js";
import { resetSearch, clearAllPins, clearPendingSelection } from "./places.js";

function setCitySwitching(busy) {
  state.switchingCity = busy;
  ui.cityInput.disabled = busy;
  ui.applyCityButton.disabled = busy;
  ui.searchButton.disabled = busy;
  ui.keywordInput.disabled = busy;
  ui.applyCityButton.classList.toggle("is-loading", busy);
  ui.applyCityButton.setAttribute("aria-busy", String(busy));
  syncRouteActions();
}

function normalizeCity(name) {
  return name.trim().replace(/市$/, "").trim();
}

function locateCity(name) {
  const key = Object.keys(cityCatalog).find(key => cityCatalog[key].label === name);
  if (key) return Promise.resolve({ key, ...cityCatalog[key] });

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("城市定位超时，请重试。")), 12000);
    try {
      state.geocoder.getLocation(name, (status, result) => {
        clearTimeout(timer);
        const entry = status === "complete" && result?.geocodes?.[0];
        const lng = Number(entry?.location?.lng);
        const lat = Number(entry?.location?.lat);
        if (entry?.location?.lng == null || entry?.location?.lat == null ||
            !(Math.abs(lng) <= 180 && Math.abs(lat) <= 90)) {
          reject(new Error("未能识别该城市，请检查输入。"));
          return;
        }
        const municipality = entry.level === "省" && /市$/.test(entry.province);
        if (entry.level && !municipality && !/市|区县|县|自治州|地区|盟/.test(entry.level)) {
          reject(new Error("请填写城市名称，景点或车站请用地点搜索。"));
          return;
        }
        const city = typeof entry.city === "string" && normalizeCity(entry.city);
        const label = city || name;
        resolve({ key: null, label, searchCity: label, center: [lng, lat] });
      });
    } catch {
      clearTimeout(timer);
      reject(new Error("城市定位暂不可用，请稍后再试。"));
    }
  });
}

function focusCity(city) {
  // The location is already resolved. A second asynchronous map.setCity()
  // could pan back to an older city after the next switch.
  if (state.map.setZoomAndCenter) {
    state.map.setZoomAndCenter(11, city.center);
  } else {
    state.map.setCenter(city.center);
    state.map.setZoom(11);
  }
}

export async function moveToCustomCity(cityName) {
  if (!state.ready || state.switchingCity) return;
  const name = normalizeCity(cityName);
  const current = state.currentCity;
  if (!name) {
    setStatus("请输入城市名称。");
    return;
  }
  if (name === current.label) {
    applyCityInputs(current);
    setStatus("已在" + current.label + "。");
    return;
  }

  setCitySwitching(true);
  setStatus("正在定位城市…");
  try {
    const next = await locateCity(name);
    if (next.label === current.label) {
      setStatus("已在" + current.label + "。");
      return;
    }
    const count = state.pinnedPlaces.length;
    if ((count || state.hasModeData?.()) && !window.confirm("切换到" + next.label +
      "会清空三个模式在" + current.label + "的当前行程。确认切换吗？")) {
      setStatus("已保留" + current.label + "的地点。");
      return;
    }

    try {
      focusCity(next);
      state.placeSearch.setCity(next.searchCity);
    } catch {
      setStatus("城市切换失败，请重试。");
      return;
    }

    state.currentCity = next;
    clearPendingSelection();
    resetSearch();
    ui.keywordInput.value = "";
    clearAllPins();
    state.resetModes?.();
    setStatus("已切换到" + next.label + "。");
  } catch (error) {
    setStatus(error.message);
  } finally {
    setCitySwitching(false);
    applyCityInputs(state.currentCity);
  }
}
