// One interface for Plan, Wander and Meet. AMap does not cancel its callbacks:
// stop awaiting obsolete work and never cache an aborted result.
import { state } from "./state.js";
import { readSegment } from "./route.mjs";

const cache = new Map();
const plugins = new Map();
function unavailable(message) { return Object.assign(new Error(message), { name: "MapServiceError" }); }
function abortError() { return new DOMException("请求已取消", "AbortError"); }

function request(start, signal, timeout = 12000) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const abort = () => end(reject, abortError());
    const timer = setTimeout(() => end(reject, new DOMException("地图查询超时，请重试。", "TimeoutError")), timeout);
    function end(done, value) {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      done(value);
    }
    signal?.addEventListener("abort", abort, { once: true });
    try {
      start((status, data) => {
        if (status === "complete") return end(resolve, data);
        if (status === "no_data") return end(resolve, null);
        const reason = String(data?.info || data || "");
        const message = /LIMIT|QUOTA|FREQUENT/.test(reason) ? "地图请求过于频繁，请稍后重试。" :
          /INVALID_USER_DOMAIN|INVALID_USER_KEY|USERKEY_PLAT_NOMATCH/.test(reason) ? "当前域名未获地图服务授权。" :
          /PERMISSION_DENIED|定位失败|GEOLOCATION|denied/i.test(reason) ? "定位不可用，请搜索地点或在地图上选点。" : "地图服务暂不可用，请稍后重试。";
        end(reject, unavailable(message));
      });
    } catch { end(reject, unavailable("地图服务暂不可用，请稍后重试。")); }
  });
}

function plugin(name) {
  if (AMap[name]) return Promise.resolve(AMap[name]);
  if (!plugins.has(name)) {
    const load = request(done => AMap.plugin(["AMap." + name], () =>
      done(AMap[name] ? "complete" : "error", AMap[name])));
    plugins.set(name, load.finally(() => plugins.delete(name)));
  }
  return plugins.get(name);
}

// Limit overlapping comparisons and space out starts even on a cache miss burst.
// The wall clock may change between requests (e.g. system clock correction).
const pending = [];
let running = 0, next = 0, timer;
function dispatch() {
  if (!pending.length || running >= 2 || timer) return;
  const delay = next - performance.now();
  if (delay > 0) {
    timer = setTimeout(() => { timer = null; dispatch(); }, Math.ceil(delay));
    return;
  }
  const { execute, signal, resolve, reject } = pending.shift();
  if (signal?.aborted) {
    reject(abortError());
    dispatch();
    return;
  }
  running++;
  next = performance.now() + 280;
  execute().then(resolve, reject).finally(() => { running--; dispatch(); });
  dispatch();
}

function compare(key, signal, execute) {
  if (signal?.aborted) return Promise.reject(abortError());
  const cached = cache.get(key);
  if (cached && performance.now() - cached.saved < 180000) return Promise.resolve(cached.data);
  return new Promise((resolve, reject) => {
    pending.push({ execute, signal, reject, resolve: data => {
      if (signal?.aborted) return reject(abortError());
      if (cache.size >= 72) cache.delete(cache.keys().next().value);
      cache.set(key, { data, saved: performance.now() });
      resolve(data);
    } });
    dispatch();
  });
}
export function clearCache() { cache.clear(); }

const point = place => [place.lng, place.lat];
function coordinates(location) {
  const lng = location?.getLng?.() ?? location?.lng ?? location?.[0];
  const lat = location?.getLat?.() ?? location?.lat ?? location?.[1];
  if (lng == null || lat == null || lng === "" || lat === "" || Math.abs(lng) > 180 || Math.abs(lat) > 90 ||
      !Number.isFinite(+lng) || !Number.isFinite(+lat)) return null;
  return { lng: +lng, lat: +lat };
}

export async function locate(signal) {
  const Geo = await plugin("Geolocation");
  const service = new Geo({ enableHighAccuracy: true, convert: true, timeout: 10000,
    noIpLocate: 3, showMarker: false, showCircle: false, panToLocation: false });
  const result = await request(done => service.getCurrentPosition(done), signal);
  const coords = coordinates(result?.position);
  if (!coords || result.accuracy > 500) throw new Error("定位精度不足，请在地图上选点。");
  const region = result.addressComponent;
  const city = String(region?.city || "") || String(region?.province || "");
  if (/市$/.test(city) && city.replace(/市$/, "") !== state.currentCity.label.replace(/市$/, "")) {
    throw new Error("当前位置在" + city + "，请先切换城市。");
  }
  return { ...coords, name: "我的位置", address: state.currentCity.label, accuracy: result.accuracy };
}

export function nearby(center, keyword, radius, signal) {
  const city = state.currentCity.searchCity;
  const range = Math.min(50000, Math.max(1, Math.round(radius)));
  return compare(JSON.stringify([city, ...point(center), keyword, range]), signal, async () => {
    const search = new AMap.PlaceSearch({ city, citylimit: true, extensions: "all",
      pageSize: 25, pageIndex: 1, autoFitView: false });
    const result = await request(done => search.searchNearBy(keyword, point(center), range, done), signal);
    return (result?.poiList?.pois || []).flatMap(poi => {
      const coords = coordinates(poi.location);
      if (!coords || !poi.name) return [];
      return [{ ...coords, name: String(poi.name), address: String(poi.address || poi.district || city),
        type: String(poi.type || ""), id: poi.id, distance: Number(poi.distance),
        businessHours: String(poi.business?.opentime_today || poi.biz_ext?.open_time || poi.open_time || "") }];
    });
  });
}

export async function route(from, to, mode, signal, force = false) {
  const city = state.currentCity.searchCity;
  async function compute() {
    let service = state[mode];
    if (mode === "transit") {
      const Transfer = await plugin("Transfer");
      service = new Transfer({ city, policy: AMap.TransferPolicy?.LEAST_TIME ?? 0 });
    }
    if (!service?.search) throw unavailable("该交通方式暂不可用。");
    const result = await request(done => service.search(point(from), point(to), done), signal);
    const plan = result?.plans?.[0];
    const routeData = plan ? { ...plan, steps: (plan.segments || []).map(s => s.transit) } : result;
    const segment = readSegment(routeData);
    if (!segment) throw new Error("未找到可用路线。");
    return segment;
  }
  // Plan is already serialized. Explicit recalculation must request fresh times.
  if (state.mode === "plan" || force) return compute();
  return compare(JSON.stringify([city, mode, ...point(from), ...point(to)]), signal, compute);
}
