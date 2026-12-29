// Keep a single map and search field. Mode instances own their drafts and
// presentation, while only this controller can replace the active map layers.
import { state, ui } from "./state.js";
import { setStatus } from "./view.js";
import { expandSheet, showCityPicker, fitPlaces, revealRouteMap, scheduleRouteFit } from "./panel.js";
import { addPin, resetSearch, clearPendingSelection, clearAllPins, showPlanMarkers, restoreDraft } from "./places.js";
import { saveDraft } from "./itinerary.js";
import { suspendPlan, resumePlan } from "./directions.js";
import { markerContent, drawPath, removePath } from "./map-style.js";
import { nearby, route, locate, clearCache } from "./provider.js";
import { renderPoster, download } from "./poster.js";

const shell = document.querySelector(".city-spots-shell");
const plan = document.querySelector("#itinerary");
const panel = name => document.getElementById(name + "-panel");
const tabs = document.querySelectorAll(".city-modes button");
const results = document.querySelector(".results");
const gps = document.getElementById("locate");
const prompts = { plan: "搜索地点或景点", wander: "搜索起点", meet: "搜索出发点" };
const instances = new Map();
const layers = [];
let version = 0, locationRequest;

function erase() {
  for (const layer of layers.splice(0)) removePath(layer);
  state.refitMode = null;
}

function draw(pins, legs = []) {
  erase();
  if (!pins.length) return;
  const bounds = [...pins];
  for (const { from, to, segment, mode, color } of legs) {
    const approx = !segment?.path || segment.path.length < 2;
    const path = approx ? [[from.lng, from.lat], [to.lng, to.lat]] : segment.path;
    layers.push(...drawPath(path, color || mode, approx));
    bounds.push({ ...from, segment }, to);
  }
  for (const { name, lng, lat, label, color } of pins) {
    const content = markerContent(String(label));
    if (color) { content.style.background = color; content.style.color = "#fff"; }
    layers.push(new AMap.Marker({ position: [lng, lat], title: name, map: state.map, zIndex: 120,
      offset: new AMap.Pixel(-14, -14), content }));
  }
  const first = pins[0];
  if (pins.every(p => p.lng === first.lng && p.lat === first.lat)) {
    state.map.setCenter([first.lng, first.lat]);
    state.map.setZoom(14);
  } else {
    state.refitMode = () => fitPlaces(false, bounds);
    scheduleRouteFit();
  }
}

function prompt(text = prompts[state.mode]) {
  ui.keywordInput.placeholder = text;
  ui.keywordInput.setAttribute("aria-label", text);
}

function clearLookup() {
  resetSearch();
  clearPendingSelection();
  showCityPicker(false);
  ui.keywordInput.value = "";
  prompt();
  cancelLocation();
}

function cancelLocation() {
  if (!locationRequest) return;
  if (ui.status.textContent === "正在获取位置…") setStatus("");
  locationRequest.abort();
  locationRequest = null;
  gps.removeAttribute("aria-busy");
}

async function useLocation() {
  if (locationRequest || state.switchingCity) return;
  const task = locationRequest = new AbortController();
  gps.setAttribute("aria-busy", "true");
  setStatus("正在获取位置…");
  try {
    const place = await locate(task.signal);
    if (task !== locationRequest || state.switchingCity) return;
    clearLookup();
    addPin(place.name, place.address, place.lng, place.lat);
  } catch (error) {
    if (task === locationRequest) setStatus(error.message);
  } finally {
    if (task === locationRequest) cancelLocation();
  }
}

function basic({ name, address, lng, lat, stay }) {
  return { name, address: String(address || ""), lng, lat, stay: stay || 0 };
}

async function toPlan(places, settings) {
  if (settings && state.pinnedPlaces.length && !confirm("用漫游路线替换已有的路线规划？")) return;
  if (!await switchMode("plan")) return;
  if (settings) {
    clearAllPins();
    restoreDraft({ places: places.map(basic), transportMode: settings.mode, loop: settings.loop, isRouteActive: true });
    saveDraft(state);
  } else {
    const p = places[0];
    addPin(p.name, p.address, p.lng, p.lat);
    expandSheet();
  }
}

async function transfer(target, places) {
  if (!places.length || (instances.get(target)?.hasData &&
      !confirm(target === "meet" ? "用当前路线的地点替换会面出发点？" : "用选中的地点重新开始漫游？"))) return;
  if (!await switchMode(target)) return;
  const instance = instances.get(target);
  if (target === "meet") instance.reset();
  for (const place of places) instance.add(basic(place));
}

async function exportCard(name, data) {
  const id = version;
  const city = state.currentCity.label;
  let canvas;
  if (name === "meet") {
    // Pass only public meeting details. No origins, participants or paths.
    const { invitation } = await import(shell.dataset.cards);
    if (id !== version) return;
    canvas = invitation(city, data);
  } else {
    const stops = data.places.map((p, i) => {
      const leg = data.legs[i];
      return { ...basic(p), mode: leg?.mode, segment: leg?.segment, hasPath: leg?.segment?.path.length >= 2 };
    });
    const now = new Date();
    canvas = renderPoster(city, stops, now.toLocaleDateString("zh-CN"), now.toTimeString().slice(0, 5), data.legs.length === stops.length, "Wander");
  }
  await download(canvas, (name === "meet" ? "相约见面" : "城市漫游") + "-" + city, () => version === id);
  if (id === version) setStatus("图片已导出。");
}

function modeAPI(name) {
  return {
    city: () => state.currentCity.label, nearby, route, locate,
    draw: (...args) => { if (state.mode === name) draw(...args); },
    status: text => { if (state.mode === name) setStatus(text); },
    focusSearch(text) { clearLookup(); prompt(text); ui.keywordInput.focus(); },
    revealMap: revealRouteMap, expand: expandSheet, toPlan,
    toWander: place => transfer("wander", [place]),
    exportMeet: data => exportCard("meet", data), exportWander: data => exportCard("wander", data)
  };
}

async function switchMode(name) {
  if (!state.ready || state.switchingCity) return false;
  const id = ++version;
  const tabsBar = document.querySelector(".city-modes");
  tabsBar.removeAttribute("aria-busy");
  if (name === state.mode) return true;
  if (name !== "plan" && !instances.has(name)) {
    tabsBar.setAttribute("aria-busy", "true");
    try {
      const module = await import(shell.dataset[name]);
      if (id !== version || state.switchingCity) return false;
      const create = name === "meet" ? module.createMeet : module.createWander;
      instances.set(name, create(panel(name), modeAPI(name)));
    } catch {
      setStatus("暂时无法加载此模式，请检查网络后重试。");
      return false;
    } finally {
      if (id === version) tabsBar.removeAttribute("aria-busy");
    }
  }
  clearLookup();
  if (state.mode === "plan") {
    suspendPlan();
    showPlanMarkers(false);
  } else {
    instances.get(state.mode).hide();
    erase();
  }
  state.mode = shell.dataset.workspace = name;
  prompt();
  setStatus("");
  for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.workspace === name));
  document.getElementById("sheet-handle").setAttribute("aria-controls", name === "plan" ? "itinerary" : name + "-panel");
  plan.hidden = name !== "plan";
  for (const key of ["wander", "meet"]) panel(key).hidden = key !== name;
  if (name === "plan") {
    plan.querySelector(".panel-scroll").prepend(results);
    showPlanMarkers(true);
    resumePlan();
    if (state.pinnedPlaces.length > 1) fitPlaces();
    else if (state.pinnedPlaces.length) state.map.setCenter([state.pinnedPlaces[0].lng, state.pinnedPlaces[0].lat]);
    revealRouteMap();
  } else {
    document.getElementById("mode-results").append(results);
    instances.get(name).show();
    expandSheet();
  }
  return true;
}

export function bindModes() {
  tabs.forEach(tab => tab.addEventListener("click", () => switchMode(tab.dataset.workspace)));
  gps.addEventListener("click", useLocation);
  // Explicit edits take precedence over an older GPS request, even if the
  // browser delivers the position after a new journey has been generated.
  state.cancelLocation = cancelLocation;
  const controls = shell.querySelector(".city-spots-panel");
  controls.addEventListener("input", cancelLocation, true);
  controls.addEventListener("click", event => {
    if (event.target.closest("button:not(#locate):not(#sheet-handle)")) cancelLocation();
  }, true);
  document.getElementById("from-plan-wander").onclick = () => transfer("wander", state.pinnedPlaces.slice(0, 1));
  document.getElementById("from-plan-meet").onclick = () => transfer("meet", state.pinnedPlaces);
  state.addOrigin = place => {
    clearLookup();
    instances.get(state.mode).add(place);
  };
  state.hasModeData = () => [...instances.values()].some(instance => instance.hasData);
  state.resetModes = () => {
    version++;
    document.querySelector(".city-modes").removeAttribute("aria-busy");
    clearLookup();
    erase();
    clearCache();
    instances.forEach(instance => instance.reset());
  };
}
