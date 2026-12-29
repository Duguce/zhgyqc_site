import test from "node:test";
import assert from "node:assert/strict";
import { routeSummary, routeProgress, routeLegs, routeBounds } from "../../assets/city-spots/route.mjs";
import { suggestOrder } from "../../assets/city-spots/plan-order.mjs";
import { saveDraft, loadDraft } from "../../assets/city-spots/itinerary.js";

const stops = [
  {name: "湖畔", address: "码头", lng: 116.3, lat: 39.5, stay: 5},
  {name: "古塔", address: "山顶", lng: 116.5, lat: 39.5, stay: 30},
  {name: "城门", address: "南街", lng: 116.4, lat: 39.5, stay: 15}
];

test("Plan fixes the start, preserves station metadata and reduces open-route detours", () => {
  const order = suggestOrder(stops, false);
  assert.deepEqual(order, [stops[0], stops[2], stops[1]]);
  assert.equal(order[1], stops[2]);
  assert.ok(routeSummary(order).totalKm < routeSummary(stops).totalKm);
  assert.deepEqual(suggestOrder(order, false), order);
  assert.deepEqual(suggestOrder(stops, true), stops, "all triangle orders have the same loop length");
  const crossed = [...stops, {...stops[0], lat: 39.6}];
  const closed = suggestOrder(crossed, true);
  assert.equal(closed[0], crossed[0]);
  assert.ok(routeSummary(closed, true).totalKm < routeSummary(crossed, true).totalKm);
});

test("Plan counts the return leg once and includes each stay exactly once", () => {
  assert.equal(routeLegs(stops.slice(0, 1), true).length, 0);
  const route = stops.map(place => ({ ...place, segment: { meters: 1500, seconds: 300, path: [] } }));
  route[2].segment.path.push([117, 41]);
  assert.equal(routeBounds(route).north, 41);
  assert.equal(routeSummary(route, true).seconds, 3900);
  assert.equal(routeSummary(route, true).totalKm, 4.5);
  assert.equal(routeSummary(route, false).seconds, 3600);
  assert.equal(routeSummary(route, false).totalKm, 3);
  route[2].segment = null;
  assert.equal(routeProgress(route, false).complete, true);
  assert.equal(routeProgress(route, true).failed, 1);
  assert.equal(routeSummary(route, true).seconds, 0);
  route[2].segmentTrafficLoading = true;
  assert.equal(routeProgress(route, true).loading, 1);
});

test("Plan reloads transit, duration and loop settings and discards invalid drafts", t => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  let value;
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true,
    value: { getItem: () => value, setItem: (_, text) => { value = text; }, removeItem: () => { value = null; } } });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "sessionStorage", prior);
    else delete globalThis.sessionStorage;
  });
  const draft = { currentCity: {label:"北京", center:[116.3, 39.5]}, pinnedPlaces:stops,
    loop:true, isRouteActive:true, transportMode:"transit" };
  saveDraft(draft);
  const restored = loadDraft();
  assert.equal(restored.loop, true);
  assert.equal(restored.transportMode, "transit");
  assert.deepEqual(restored.places.map(p => p.stay), [5,30,15]);
  for (const stay of [-1, 1.5, 1441, "5"]) {
    saveDraft({...draft, pinnedPlaces: [...stops, {...stops[0], stay}]});
    assert.equal(loadDraft(), null);
  }
  saveDraft({...draft, loop: "false"});
  assert.equal(loadDraft(), null);
});
