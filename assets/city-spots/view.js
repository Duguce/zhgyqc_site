import { state, ui, syncRouteActions } from "./state.js";
import { routeLegs } from "./route.mjs";
import { icon, modes } from "./icons.js";
import { showCityPicker, revealResults } from "./panel.js";

export function applyCityInputs(city) {
  ui.cityInput.value = city.label;
  showCityPicker(false);
}

export function setStatus(message) {
  const shell = document.querySelector(".city-spots-shell");
  shell.classList.toggle("map-ready", state.ready);
  document.getElementById("map-message").textContent = state.ready ? "" : message;
  ui.status.textContent = state.ready ? message : "";
}

export function syncStats() {
  ui.statCity.textContent = state.currentCity.label;
  ui.statPins.textContent = String(state.pinnedPlaces.length);
  syncRouteActions();
}

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function meta(name, address) {
  return '<div class="place-meta"><strong>' + name + '</strong><span>' +
    escapeHtml(address) + '</span></div>';
}

export function renderSearchResults(list) {
  ui.resultsList.innerHTML = list.length ? list.map((poi, index) => {
    const name = escapeHtml(poi.name || "未命名地点");
    return `<li>${meta(name, poi.address || poi.district || state.currentCity.label)}
      <button data-result-index="${index}" aria-label="添加${name}">${icon("plus")}添加</button></li>`;
  }).join("") : "<li>换个关键词试试</li>";
  revealResults();
}

function leg(place, index) {
  const selected = place.segmentMode || state.transportMode;
  const options = Object.entries(modes).map(([mode, {label}]) =>
    `<button class="city-spots-seg-btn${mode === selected ? " sel" : ""}" data-sid="${index}"
      data-mode="${mode}" title="${label}" aria-label="第 ${index+1} 段${label}"
      aria-pressed="${mode === selected}">${icon(mode)}</button>`).join("");
  return `<div class="leg">
    <span class="${!place.segment && !place.segmentTrafficLoading ? "warning" : ""}">
      ${place.segmentTrafficLoading ? "正在查询…" : escapeHtml(place.segmentTraffic || "暂无路线")}
    </span>
    <div class="travel-options" role="group" aria-label="第 ${index+1} 段交通方式">${options}</div>
  </div>`;
}

function station(place, index, places) {
  const name = escapeHtml(place.name || "未命名地点");
  const last = index === places.length - 1;
  const marker = place.marker?.getContent?.();
  if (marker?.classList) {
    marker.textContent = String(index + 1);
    marker.classList.toggle("destination", places.length > 1 && (state.loop ? !index : last));
  }
  const control = (action, label, glyph, disabled) =>
    `<button data-pin-index="${index}" data-action="${action}" aria-label="${label}${name}"
      title="${label}" ${disabled ? "disabled" : ""}>${icon(glyph)}</button>`;
  return `<li data-pin-item-index="${index}" draggable="true">
    <div class="station">
      <span class="stop-number">${index + 1}</span>
      ${meta(name, place.address || place.lng.toFixed(5) + ", " + place.lat.toFixed(5))}
      <div class="station-controls">
        ${places.length > 1 ? control("up", "上移", "up", !index) + control("down", "下移", "down", last) : ""}
        ${control("delete", "删除", "close")}
      </div>
    </div>
    <div class="stay-info">${place.stay ? "停留 " + place.stay + " 分钟" : ""}</div>
    <label class="stay-editor">停留
      <input type="number" inputmode="numeric" min="0" max="1440" step="1" placeholder="0"
        aria-label="第 ${index + 1} 站停留分钟数" data-stay-index="${index}" value="${place.stay || ""}">
      分钟
    </label>
    ${state.isRouteActive && (!last || state.loop) ? leg(place, index) : ""}
    ${last && state.loop ? '<div class="return-leg">' + icon("route") + '返回 · ' + escapeHtml(places[0].name) + '</div>' : ""}
  </li>`;
}

export function renderPinnedPlaces() {
  const places = state.pinnedPlaces;
  const legs = routeLegs(places, state.loop);
  const undo = state.orderUndo;
  if (undo && (undo.sorted.length !== places.length || undo.sorted.some((stop, i) => stop !== places[i]))) {
    state.orderUndo = null;
  }
  document.getElementById("plan-handoff").hidden = !places.length;
  document.getElementById("from-plan-meet").hidden = places.length < 2 || places.length > 6;
  document.getElementById("plan-options").hidden = !legs.length;
  ui.loop.checked = state.loop;
  ui.sort.disabled = places.length < 3;
  ui.sort.textContent = state.orderUndo ? "还原顺序" : "智能排序";
  ui.sort.title = state.orderUndo ? "还原排序前的路线" : "固定起点，按站间直线距离减少绕行";
  if (!legs.length) {
    ui.duration.setAttribute("aria-expanded", "false");
    ui.pinnedList.classList.remove("edit-stays");
  }
  ui.pinnedList.classList.toggle("is-loop", !!state.loop);
  ui.routeMode.classList.toggle("is-hidden", !legs.length);
  // A mixed itinerary has no selected global mode. Each option can reset all legs.
  for (const radio of ui.routeMode.querySelectorAll("input")) {
    radio.checked = legs.length
      ? legs.every(place => (place.segmentMode || state.transportMode) === radio.value)
      : radio.value === state.transportMode;
  }
  const focused = document.activeElement;
  const index = ui.pinnedList.contains(focused)
    ? [...ui.pinnedList.querySelectorAll("button")].indexOf(focused) : -1;
  ui.pinnedList.innerHTML = state.pinnedPlaces.length ? state.pinnedPlaces.map(station).join("") :
    `<li class="empty">
      <svg viewBox="0 0 180 92" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <path opacity=".4" d="M2 70h176M20 60l26-32 28 33m-14-17 16-19 24 29m17 7 25-29 23 29M31 46l15-6 11 5M9 77h56m69 0h30"/>
        <path stroke-dasharray="3 4" d="M43 66c18-15 64 0 38 7s-16 21 27 8q18-5 15-17"/>
        <circle cx="40" cy="66" r="4" fill="currentColor"/>
        <path fill="var(--site-surface)" stroke-width="2" d="M122 60s-19-22-19-35a19 19 0 1 1 38 0c0 13-19 35-19 35Z"/>
        <circle cx="122" cy="25" r="7" fill="var(--vermilion)" stroke="none"/>
      </svg>
      <strong>从第一站开始</strong>
      <span>搜索或点选地图，添加至少两个地点</span>
    </li>`;
  if (focused?.hasAttribute("data-stay-index")) {
    ui.pinnedList.querySelector('[data-stay-index="' + focused.dataset.stayIndex + '"]')?.focus({ preventScroll: true });
  } else if (index !== -1) {
    const buttons = ui.pinnedList.querySelectorAll("button");
    buttons[Math.min(index, buttons.length - 1)]?.focus({ preventScroll: true });
  }
}
