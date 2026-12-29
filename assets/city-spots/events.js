import { state, ui } from "./state.js";
import { setStatus } from "./view.js";
import { exportRoutePoster } from "./poster.js";
import { moveToCustomCity } from "./cities.js";
import { commitPlaces, clearAllPins, undoClear, clearPendingSelection, positionPendingPanel, confirmPendingSelection, addPinFromPoi, searchPlaces } from "./places.js";
import { queryAllSegments, querySingleSegment, optimizeRoute, updateLoop, updateSummary } from "./directions.js";
import { suggestOrder } from "./plan-order.mjs";
import { routeLegs } from "./route.mjs";
import { saveDraft } from "./itinerary.js";

var dragFromIndex = -1;

function movePin(from, to) {
  if (from === to || !state.pinnedPlaces[from] || !state.pinnedPlaces[to]) return;
  const [moved] = state.pinnedPlaces.splice(from, 1);
  state.pinnedPlaces.splice(to, 0, moved);
  commitPlaces();
  setStatus(moved.name + "已移至第 " + (to + 1) + " 站。");
}

export function bindEvents() {
  ui.loop.addEventListener("change", () => {
    state.loop = ui.loop.checked;
    if (state.isRouteActive) {
      updateLoop();
      saveDraft(state);
    } else commitPlaces();
  });

  ui.duration.addEventListener("click", () => {
    const show = ui.duration.getAttribute("aria-expanded") !== "true";
    ui.duration.setAttribute("aria-expanded", String(show));
    ui.pinnedList.classList.toggle("edit-stays", show);
  });

  ui.pinnedList.addEventListener("input", event => {
    const field = event.target.closest("[data-stay-index]");
    if (!field) return;
    const stop = state.pinnedPlaces[field.dataset.stayIndex];
    const minutes = Math.round(Math.max(0, Math.min(1440, Number(field.value) || 0)));
    if (field.value && Number(field.value) !== minutes) field.value = String(minutes);
    stop.stay = minutes;
    const caption = field.closest("li").querySelector(".stay-info");
    caption.textContent = minutes ? "停留 " + minutes + " 分钟" : "";
    saveDraft(state);
    updateSummary();
  });

  ui.sort.addEventListener("click", () => {
    const previous = state.pinnedPlaces;
    const undo = state.orderUndo;
    const next = undo ? undo.original : suggestOrder(previous, state.loop);
    if (next.every((stop, i) => stop === previous[i])) {
      setStatus("按站间直线距离，当前顺序已较顺路。");
      return;
    }
    state.orderUndo = undo ? null : { original: previous, sorted: next.slice() };
    state.pinnedPlaces = next;
    if (state.isRouteActive) {
      queryAllSegments();
      saveDraft(state);
    } else {
      commitPlaces();
      setStatus(undo ? "已还原原有顺序。" : "保留起点，已按站间直线距离减少绕行。");
    }
  });

  ui.applyCityButton.addEventListener("click", function () {
    moveToCustomCity(ui.cityInput.value);
  });

  ui.cityInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      moveToCustomCity(ui.cityInput.value);
    }
  });

  ui.confirmPointButton.addEventListener("click", function () {
    confirmPendingSelection();
  });

  ui.cancelPointButton.addEventListener("click", function () {
    clearPendingSelection();
    setStatus("已取消点位选择。");
  });

  ui.searchButton.addEventListener("click", function () {
    searchPlaces();
  });

  ui.keywordInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      searchPlaces();
    }
  });

  ui.resultsList.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-result-index]");
    if (!button) {
      return;
    }

    var poi = state.results[Number(button.dataset.resultIndex)];
    if (!poi) {
      return;
    }

    addPinFromPoi(poi);
  });

  ui.pinnedList.addEventListener("click", function (event) {
    var button = event.target.closest("button[data-pin-index]");
    if (!button) {
      return;
    }

    var index = Number(button.dataset.pinIndex);
    if (!Number.isInteger(index) || index < 0 || index >= state.pinnedPlaces.length) {
      return;
    }

    var action = button.dataset.action;
    if (action === "up" || action === "down") {
      const target = action === "up" ? index - 1 : index + 1;
      movePin(index, target);
      const row = ui.pinnedList.querySelector('[data-pin-item-index="' + target + '"]');
      const next = row?.querySelector('[data-action="' + action + '"]:enabled') ||
        row?.querySelector('[data-action="up"]:enabled, [data-action="down"]:enabled');
      next?.focus();
      return;
    }
    if (action === "delete") {
      var selected = state.pinnedPlaces[index];
      if (selected && selected.marker) {
        selected.marker.setMap(null);
      }
      state.pinnedPlaces.splice(index, 1);
      commitPlaces();
      setStatus("已删除该地点。");
    }
  });

  ui.pinnedList.addEventListener("dragstart", function (event) {
    var item = event.target.closest("li[data-pin-item-index]");
    if (!item) { return; }
    dragFromIndex = Number(item.dataset.pinItemIndex);
    if (!Number.isInteger(dragFromIndex) || dragFromIndex < 0 || dragFromIndex >= state.pinnedPlaces.length) {
      dragFromIndex = -1;
      return;
    }
    item.classList.add("is-dragging");
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(dragFromIndex));
    }
  });

  ui.pinnedList.addEventListener("dragover", function (event) {
    var item = event.target.closest("li[data-pin-item-index]");
    if (!item) { return; }
    event.preventDefault();
    var all = ui.pinnedList.querySelectorAll("li[data-pin-item-index]");
    all.forEach(function (el) { el.classList.remove("is-drop-target"); });
    item.classList.add("is-drop-target");
  });

  ui.pinnedList.addEventListener("drop", function (event) {
    event.preventDefault();
    var toItem = event.target.closest("li[data-pin-item-index]");
    if (!toItem || dragFromIndex < 0) { return; }
    var toIndex = Number(toItem.dataset.pinItemIndex);
    if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= state.pinnedPlaces.length || toIndex === dragFromIndex) {
      return;
    }

    movePin(dragFromIndex, toIndex);
    dragFromIndex = -1;
  });

  ui.pinnedList.addEventListener("dragend", function () {
    dragFromIndex = -1;
    var all = ui.pinnedList.querySelectorAll("li[data-pin-item-index]");
    all.forEach(function (el) {
      el.classList.remove("is-dragging");
      el.classList.remove("is-drop-target");
    });
  });

  ui.clearPinsButton.addEventListener("click", function () {
    clearAllPins(true);
    setStatus("已清空所有地点。");
  });
  ui.undoClearButton.addEventListener("click", undoClear);

  ui.optimizeRouteButton.addEventListener("click", function () {
    optimizeRoute(state.isRouteActive);
    saveDraft(state);
  });

  ui.exportRouteImageButton.addEventListener("click", function () {
    exportRoutePoster();
  });

  // Global transport mode radio change — resets all segments to this default
  var modeRadios = document.querySelectorAll("input[name='route-mode']");
  for (var mi = 0; mi < modeRadios.length; mi++) {
    modeRadios[mi].addEventListener("change", function () {
      if (this.checked) {
        state.transportMode = this.value;
      }
      // Reset per-segment overrides
      for (var i = 0; i < state.pinnedPlaces.length; i++) {
        state.pinnedPlaces[i].segmentMode = null;
      }
      saveDraft(state);
      if (state.isRouteActive) {
        queryAllSegments();
      }
    });
  }

  // Per-segment transport mode click handler
  ui.pinnedList.addEventListener("click", function (event) {
    var segBtn = event.target.closest(".city-spots-seg-btn");
    if (!segBtn) { return; }
    if (!state.isRouteActive) { return; }

    var sid = parseInt(segBtn.dataset.sid, 10);
    var mode = segBtn.dataset.mode;
    if (sid < 0 || sid >= routeLegs(state.pinnedPlaces, state.loop).length) { return; }

    state.pinnedPlaces[sid].segmentMode = mode;
    saveDraft(state);
    querySingleSegment(sid);
  });

  window.addEventListener("resize", function () {
    positionPendingPanel();
  });
}
