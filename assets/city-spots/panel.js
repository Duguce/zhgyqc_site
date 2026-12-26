import { ui, state, cityCatalog } from "./state.js";
import { icon } from "./icons.js";

const shell = document.querySelector(".city-spots-shell");
const handle = document.getElementById("sheet-handle");
const picker = document.getElementById("city-picker");
const choose = ui.chooseCityButton;
const narrow = matchMedia("(max-width: 760px)");
const sheetSizes = ["closed", "half", "full"];

function setSheet(size) {
  shell.dataset.sheet = size;
  handle.setAttribute("aria-expanded", String(size !== "closed"));
  handle.setAttribute("aria-label", size === "full" ? "收起路线面板" : size === "half" ? "展开全部路线" : "展开路线面板");
  if (size === "closed") showCityPicker(false);
}

export function showCityPicker(open) {
  const restore = !open && picker.contains(document.activeElement);
  picker.hidden = !open;
  choose.setAttribute("aria-expanded", String(open));
  if (open) {
    if (narrow.matches) setSheet("full");
    ui.cityInput.select();
  } else if (restore) {
    choose.focus();
  }
}

export function revealResults() {
  if (narrow.matches) setSheet("full");
  document.querySelector(".panel-scroll").scrollTop = 0;
  document.querySelector(".city-spots-panel").scrollTop = 0;
}

function bindHandle() {
  // Only the grip captures vertical gestures. The list keeps native momentum scroll.
  let start;
  let dragged = false;
  handle.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    handle.setPointerCapture(event.pointerId);
    start = event.clientY;
    dragged = false;
  });
  handle.addEventListener("pointerup", event => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const delta = start - event.clientY;
    dragged = Math.abs(delta) > 16;
    if (dragged) {
      const step = (Math.abs(delta) > innerHeight * 0.36 ? 2 : 1) * Math.sign(delta);
      setSheet(sheetSizes[Math.max(0, Math.min(2, sheetSizes.indexOf(shell.dataset.sheet) + step))]);
    }
  });
  handle.addEventListener("click", event => {
    if (!dragged || !event.detail) setSheet(sheetSizes[(sheetSizes.indexOf(shell.dataset.sheet) + 1) % 3]);
    dragged = false;
  });
  handle.addEventListener("keydown", event => {
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const target = sheetSizes.indexOf(shell.dataset.sheet) + (event.key === "ArrowUp" ? 1 : -1);
    if (sheetSizes[target]) setSheet(sheetSizes[target]);
  });
  narrow.addEventListener("change", () => setSheet("half"));
  setSheet("half");
}

export function bindPanel(resetSearch, positionPendingPanel) {
  for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = icon(el.dataset.icon);
  bindHandle();
  // Mobile browsers can keep the layout viewport tall behind the keyboard.
  if (window.visualViewport) {
    const fitKeyboard = () => {
      const height = window.visualViewport.height;
      const keyboard = narrow.matches && window.visualViewport.scale === 1 && height < innerHeight - 100;
      document.body.classList.toggle("keyboard-open", keyboard);
      if (keyboard) shell.style.setProperty("--available", height + "px");
    };
    window.visualViewport.addEventListener("resize", fitKeyboard);
  }
  choose.addEventListener("click", () => showCityPicker(picker.hidden));
  for (const {label} of Object.values(cityCatalog)) {
    const quick = document.createElement("button");
    quick.textContent = label;
    quick.onclick = () => {
      if (state.switchingCity) return;
      ui.cityInput.value = label;
      ui.applyCityButton.click();
    };
    document.getElementById("quick-cities").append(quick);
  }
  ui.keywordInput.addEventListener("focus", () => {
    showCityPicker(false);
    if (narrow.matches) setSheet("full");
  });
  ui.keywordInput.addEventListener("input", resetSearch);
  document.getElementById("close-results").onclick = () => {
    resetSearch();
    ui.keywordInput.select();
  };
  ui.optimizeRouteButton.addEventListener("click", () => {
    resetSearch();
    showCityPicker(false);
    if (narrow.matches) setSheet("half");
    document.querySelector(".panel-scroll").scrollTop = 0;
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.isComposing) return;
    if (!picker.hidden) showCityPicker(false);
    else if (!ui.pendingPointPanel.classList.contains("is-hidden")) ui.cancelPointButton.click();
    else if (ui.resultsList.childElementCount) resetSearch();
    else if (narrow.matches) setSheet(shell.dataset.sheet === "full" ? "half" : "closed");
  });
  const map = document.getElementById("city-spots-map");
  map.addEventListener("pointerdown", () => {
    showCityPicker(false);
    if (narrow.matches && shell.dataset.sheet === "full") setSheet("half");
  });
  new ResizeObserver(() => {
    state.map?.resize?.();
    positionPendingPanel();
  }).observe(map);
}
