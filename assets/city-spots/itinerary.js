import { modes } from "./icons.js";

// Only confirmed stops and the planning choices belong in this tab's draft.
// Never persist map objects, search results, paths or travel times.
const key = "city-spots.route.v1";

function stopFields({ name, address, lng, lat, segmentMode, stay }) {
  return { name: String(name), address: String(address), lng, lat, segmentMode, ...(stay ? {stay} : {}) };
}

function discard() {
  try { sessionStorage.removeItem(key); }
  catch { /* Storage can be unavailable even when reading its property. */ }
}

export function saveDraft({ currentCity, pinnedPlaces, transportMode, isRouteActive, loop }) {
  if (!pinnedPlaces.length) return discard();
  try {
    const { label, center } = currentCity;
    const places = pinnedPlaces.map(stopFields);
    sessionStorage.setItem(key, JSON.stringify({ label, center, places, transportMode, isRouteActive, loop }));
  } catch {
    // A quota failure must not bring back an older itinerary after clearing or editing.
    discard();
  }
}

const validPoint = (lng, lat) => Number.isFinite(lng) && Number.isFinite(lat) &&
  Math.abs(lng) <= 180 && Math.abs(lat) <= 90;
const validMode = mode => Object.keys(modes).includes(mode);
const validStop = place => typeof place?.name === "string" && typeof place.address === "string" &&
  (place.stay === undefined || (Number.isInteger(place.stay) && place.stay >= 0 && place.stay <= 1440)) &&
  validPoint(place.lng, place.lat) && (place.segmentMode == null || validMode(place.segmentMode));

export function loadDraft() {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw === null) return null;
    const { label, center, places, transportMode, isRouteActive, loop } = JSON.parse(raw);
    if (typeof label === "string" && label.trim() && Array.isArray(center) &&
        center.length === 2 && validPoint(...center) && validMode(transportMode) &&
        typeof isRouteActive === "boolean" && Array.isArray(places) &&
        (loop === undefined || typeof loop === "boolean") &&
        places.length >= (isRouteActive || loop ? 2 : 1) && places.every(validStop)) {
      return {
        city: { label, searchCity: label, center },
        places: places.map(stopFields), transportMode, isRouteActive, ...(loop !== undefined ? {loop} : {})
      };
    }
  } catch { /* A corrupted or blocked draft must not prevent map startup. */ }
  discard();
  return null;
}
