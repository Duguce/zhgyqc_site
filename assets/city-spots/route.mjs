// Map results may use LngLat objects, coordinate pairs or strings.
function point(value) {
  if (!value || typeof value !== 'object') return null;
  if (Array.isArray(value) && (value[0] == null || value[1] == null || value[0] === '' || value[1] === '')) return null;
  const lng = Number(value.getLng?.() ?? value.lng ?? value[0]);
  const lat = Number(value.getLat?.() ?? value.lat ?? value[1]);
  return Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? [lng, lat] : null;
}

function pathPoints(path) {
  if (!path) return [];
  if (typeof path === 'string') {
    return path.split(';').map(pair => point(pair.split(','))).filter(Boolean);
  }
  if (!Array.isArray(path)) return [point(path)].filter(Boolean);
  if (typeof path[0] === 'number') return [point(path)].filter(Boolean);
  return path.map(point).filter(Boolean);
}

// A provider may return the same geometry both as steps and as a flat path.
// Pick a single representation so the line never doubles back on itself.
function segmentPoints(segment) {
  const steps = (segment.steps || []).flatMap(step => pathPoints(step?.path));
  if (steps.length >= 2) return steps;
  const path = pathPoints(segment.path);
  return path.length >= 2 ? path : pathPoints(segment.paths);
}

export function routePoints(route, includeEndpoints = true) {
  const rides = (route.rides || []).filter(Boolean).flatMap(segmentPoints);
  if (rides.length >= 2) return rides;
  const path = segmentPoints(route);
  if (path.length >= 2) return path;
  return includeEndpoints ? [point(route.origin), point(route.destination)].filter(Boolean) : [];
}

// Keep the provider path distinct from a straight line between endpoints.
// An itinerary may have a valid distance but no drawable geometry.
export function readSegment(result) {
  const route = result?.routes?.[0] || result?.route || result?.data?.routes?.[0] ||
    result?.paths?.[0] || result;
  if (!route) return null;
  const ride = route.rides?.[0] || result.rides?.[0];
  const meters = Number(route.distance || result.distance || ride?.distance);
  const seconds = Number(route.time || result.time || ride?.time);
  if (!Number.isFinite(meters) || meters <= 0) return null;
  let path = routePoints(route, false);
  if (!path.length && result !== route) path = routePoints(result, false);
  return { meters, seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 0, path };
}

// A stop owns its outgoing leg. A loop adds a leg from the last stop
// back to the first, without a second pin, visit or stay at the origin.
export function routeLegs(places, loop) {
  return loop && places.length > 1 ? places : places.slice(0, -1);
}

export function routeProgress(places, loop) {
  const legs = routeLegs(places, loop);
  const loading = legs.filter(place => place.segmentTrafficLoading).length;
  const failed = legs.filter(place => !place.segmentTrafficLoading && !place.segment).length;
  const complete = legs.length > 0 && !loading && !failed;
  return { loading, failed, complete };
}

// A road can loop far outside the stops, and snapped paths can miss the pins.
// Scan the normalized coordinates without copying or spreading long paths.
export function routeBounds(places) {
  if (!places.length) return null;
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  function include(lng, lat) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  for (const place of places) {
    include(place.lng, place.lat);
    for (const [lng, lat] of place.segment?.path ?? []) include(lng, lat);
  }
  return { west, east, south, north };
}

export function formatDuration(seconds) {
  if (!seconds) return '暂无数据';
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return (hours ? hours + '小时' : '') + (minutes % 60 ? minutes % 60 + '分钟' : '');
}

export function straightLineKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}

export function routeSummary(places, loop) {
  const segments = routeLegs(places, loop);
  const hasDistance = segments.every(p => p.segment?.meters > 0);
  const hasDuration = segments.every(p => p.segment?.seconds > 0);
  const totalKm = segments.reduce((sum, p, index) =>
    sum + (hasDistance ? p.segment.meters / 1000 : straightLineKm(p, places[index + 1] || places[0])), 0);
  const staySeconds = places.reduce((sum, p) => sum + (p.stay || 0) * 60, 0);
  const seconds = hasDuration ? segments.reduce((sum, p) => sum + p.segment.seconds, staySeconds) : 0;
  return {totalKm, seconds, staySeconds, distanceLabel: hasDistance ? '路线总里程' : '直线距离合计'};
}
