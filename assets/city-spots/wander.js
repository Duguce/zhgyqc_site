import { distanceMeters, footprints, generateWalk, interests } from "./wander.mjs";
import { formatDuration } from "./route.mjs";
import { icon, modes } from "./icons.js";

const timeChoices = { 30: "30 分钟", 60: "1 小时", 240: "半天", 480: "一天" };
const transport = Object.fromEntries(["walking", "riding", "driving"].map(key => [key, modes[key].label]));
const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const initial = () => ({ minutes: 60, selected: [], mode: "walking", loop: true, avoid: true, blind: false });

function choices(field, label, items, selected) {
  return `<div class="mode-field">
    <div class="mode-label">${label}</div>
    <div class="mode-options w-${field}" role="group" aria-label="${label}">
      ${Object.entries(items).map(([key, name]) =>
        `<button type="button" data-w-${field}="${key}" aria-pressed="${selected.includes(key)}">${field === "transport" ? icon(key) : ""}${name}</button>`).join("")}
    </div>
  </div>`;
}

function toggle(key, label, checked) {
  return `<label class="w-toggle">${label}<input type="checkbox" role="switch" id="wander-${key}" ${checked ? "checked" : ""}></label>`;
}

function panel({ minutes, selected, mode, loop, avoid, blind }, start, seen) {
  const topics = [...Object.keys(interests), "随机"];
  return `<div class="w-start">
    <span class="stop-number">起</span>
    <div class="place-meta"><strong>${start ? escape(start.name) : "从哪里出发？"}</strong>
    <span>${start ? escape(start.address || "漫游起点") : "搜索地点、点选地图或使用定位"}</span></div>
    <button class="mode-link" id="wander-start">${start ? "更换" : "选择"}</button>
  </div>
  ${choices("time", "可用时间", timeChoices, [String(minutes)])}
  ${choices("interest", "想遇见什么？", Object.fromEntries(topics.map(t => [t, t])), selected.length ? selected : ["随机"])}
  ${choices("transport", "出行方式", transport, [mode])}
  <div class="w-toggles">
    ${toggle("loop", "返回出发点", loop)}
    ${toggle("blind", "盲盒模式 · 逐站揭晓", blind)}
    ${toggle("avoid", "避开去过的地点", avoid)}
    <div class="w-history mode-muted">已到访地点仅记在此设备${seen.size ?
      `<button class="mode-link" id="wander-forget">清空足迹（${seen.size}）</button>` : ""}</div>
  </div>`;
}

export function createWander(root, api) {
  const visits = footprints();
  let settings = initial();
  let start, walk, request;
  let arrived = 0;
  let mystery = false;
  let active = false;
  let finished = false;

  function draw() {
    if (!walk) return api.draw(start ? [{ ...start, label: "起" }] : []);
    const pins = walk.places.map((p, i) => ({ ...p, label: i ? String(i) : "起" }));
    if (mystery) {
      // Fit just the current connection. Even a map's zoom can disclose future stops.
      return api.draw([pins[arrived], pins[arrived + 1] || pins[0]], [walk.legs[arrived]]);
    }
    api.draw(pins, walk.legs);
  }

  function station(leg, i) {
    const home = i + 1 === walk.places.length;
    const reached = i < arrived;
    const number = home ? "返" : String(i + 1);
    if (mystery && i > arrived) {
      return `<li class="w-locked"><span class="stop-number">${number}</span>${home ? "返回出发点" : "尚未揭晓"}</li>`;
    }
    const place = walk.places[home ? 0 : i + 1];
    const detail = [modes[leg.mode].label + " " + formatDuration(leg.segment.seconds), home ? "" : "停留 " + place.stay + " 分钟"];
    if (reached) detail.push("已到达");
    const address = !home && place.address ? `<span>${escape(place.address)}</span>` : "";
    return `<li ${i === arrived ? 'aria-current="step"' : ""}>
      <span class="stop-number">${number}</span>
      <div class="place-meta"><strong>${home ? "返回 " : ""}${escape(place.name)}</strong>${address}
      <span>${detail.filter(Boolean).join(" · ")}</span></div>
      ${!reached && !home ? `<button class="mode-link" aria-label="替换第 ${number} 站" data-w-swap="${number}">换一站</button>` : ""}
    </li>`;
  }

  function summary() {
    return "约 " + formatDuration(walk.seconds) + "（含停留） · " + (walk.meters / 1000).toFixed(1) + " km";
  }

  function title() {
    const topics = [...new Set(walk.places.slice(1).map(p => p.topic))];
    return api.city() + " · " + (topics.length === 1 ? topics[0] : "城市") + "漫游";
  }

  function journey() {
    return `<div class="w-overview">
      <div><strong>${finished ? "漫游完成" : mystery ? "盲盒漫游" : escape(title())}</strong>
        <div class="mode-muted">${summary()}</div></div>
      <button class="mode-link" id="wander-edit">调整偏好</button>
    </div>
    <ol class="w-trail" aria-label="漫游路线">
      <li><span class="stop-number">起</span><div class="place-meta"><strong>${escape(start.name)}</strong></div></li>
      ${walk.legs.map(station).join("")}
    </ol>
    <div class="w-links">
      ${mystery ? '<button class="mode-link" id="wander-reveal">退出盲盒，查看全程</button>' :
        '<button class="mode-link" id="wander-plan">编辑路线</button>'}
      <button class="mode-link" id="wander-generate">换条路线</button>
      ${!finished && !mystery ? '<button class="mode-link" id="wander-export">导出纪念卡</button>' : ""}
    </div>`;
  }

  function controls() {
    if (request?.exporting) return '<button disabled>正在生成纪念卡…</button>';
    if (request) return '<button id="wander-cancel">取消</button>';
    if (!walk) return '<button class="primary" id="wander-generate">生成漫游路线</button>';
    if (finished) return `<button class="primary" id="wander-export">${icon("export")} 导出纪念卡</button>`;
    const next = mystery && arrived < walk.places.length - 2;
    return `<button id="wander-check">定位确认</button>
      <button class="primary" id="wander-arrive">${next ? "已到达，揭晓下一站" : "手动确认到达"}</button>`;
  }

  function render(scroll = false) {
    if (!active) return;
    root.classList.toggle("has-journey", !!walk);
    const focus = document.activeElement;
    const target = root.contains(focus) && (focus.id ? '#' + focus.id :
      [...focus.attributes].find(a => a.name.startsWith("data-w-")));
    const top = root.querySelector(".mode-scroll")?.scrollTop || 0;
    root.innerHTML = `<div class="mode-scroll">${walk ? journey() : panel(settings, start, visits.seen)}</div>
      <div class="mode-actions">${controls()}</div>`;
    const area = root.querySelector(".mode-scroll");
    if (request) area.inert = true;
    if (scroll && walk) {
      const row = area.querySelector('[aria-current="step"]');
      if (row) area.scrollTop = Math.max(0, row.getBoundingClientRect().top - area.getBoundingClientRect().top - 90);
    } else if (!scroll) area.scrollTop = top;
    const selector = typeof target === "string" ? target : target && `[${target.name}="${target.value}"]`;
    if (selector) root.querySelector(selector)?.focus({ preventScroll: true });
  }

  function cancel() {
    request?.abort();
    request = null;
  }

  async function run(message, task, exporting = false) {
    if (request) return;
    const controller = request = new AbortController();
    controller.exporting = exporting;
    api.status(message);
    render();
    let changed = false;
    try {
      changed = await task(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) api.status(error.message || "暂时无法完成，请稍后重试。");
    } finally {
      if (controller === request) {
        request = null;
        render(changed);
      }
    }
  }

  function generate(swap) {
    if (!start) {
      api.status("请先选择出发点。");
      return api.focusSearch("搜索起点");
    }
    run("正在核对路线和游玩时间…", async signal => {
      const result = await generateWalk({ ...settings, start, swap, current: walk, seen: visits.seen }, api, signal);
      if (signal.aborted) return;
      walk = result;
      if (!swap) {
        arrived = 0;
        finished = false;
        mystery = settings.blind;
      }
      draw();
      api.revealMap();
      api.status(walk.legs.some(leg => !leg.segment.path.length) ? "部分路段仅以直线示意。" : "出发前请确认开放时间。");
      return true;
    });
  }

  function arrive(locate) {
    const stop = walk.legs[arrived].to;
    run(locate ? "正在确认当前位置…" : "", async signal => {
      if (locate) {
        const here = await api.locate(signal);
        if (signal.aborted) return;
        const distance = distanceMeters(here, stop);
        if (here.accuracy > 150 || !(distance <= 150)) throw new Error("定位未能确认到达，已到达可手动确认。");
      }
      arrived++;
      const stored = arrived === walk.places.length || visits.remember(stop);
      finished = arrived === walk.legs.length;
      if (finished) mystery = false;
      draw();
      api.status(!stored ? "无法保存足迹，本页内仍可使用。" : finished ? "本次漫游已完成。" :
        arrived === walk.places.length - 1 ? "接下来返回出发点。" : "下一站 · " + walk.legs[arrived].to.name);
      return true;
    });
  }

  root.addEventListener("change", event => {
    const key = event.target.id.slice(7);
    if (["loop", "blind", "avoid"].includes(key)) settings[key] = event.target.checked;
  });

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || !active) return;
    if (button.id === "wander-cancel") {
      cancel();
      api.status("");
      return render();
    }
    if (request) return;
    const { wTime, wInterest, wTransport, wSwap } = button.dataset;
    if (wTime) settings.minutes = Number(wTime);
    if (wTransport) settings.mode = wTransport;
    if (wInterest) {
      const topics = settings.selected;
      settings.selected = wInterest === "随机" ? [] : topics.includes(wInterest)
        ? topics.filter(t => t !== wInterest) : [...topics, wInterest];
    }
    if (wSwap) return generate(Number(wSwap));
    switch (button.id) {
      case "wander-start": return api.focusSearch("搜索起点");
      case "wander-generate": return generate();
      case "wander-arrive": return arrive(false);
      case "wander-check": return arrive(true);
      case "wander-reveal": mystery = false; draw(); break;
      case "wander-plan": return api.toPlan(walk.places, { loop: settings.loop, mode: settings.mode });
      case "wander-export":
        return run("正在生成纪念卡…", async () => {
          await api.exportWander({ places: walk.places, legs: walk.legs, title: title(), subtitle: summary() });
        }, true);
      case "wander-edit":
        walk = null;
        draw();
        api.expand();
        api.status("");
        return render(true);
      case "wander-forget":
        if (confirm("清空这台设备上的漫游足迹？")) api.status(visits.forget() ? "足迹已清空。" : "本次足迹已清空，无法访问设备存储。");
        break;
    }
    render();
  });

  return {
    show() { active = true; render(); draw(); },
    hide() { active = false; cancel(); },
    reset() {
      cancel();
      start = walk = null;
      settings = initial();
      if (active) { render(true); draw(); }
      else root.replaceChildren();
    },
    add(place) {
      cancel();
      start = place;
      walk = null;
      if (active) { render(true); draw(); api.status("已选择出发点。"); }
    },
    get hasData() { return !!start; }
  };
}
