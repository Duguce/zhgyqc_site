// Map results may use LngLat objects, coordinate pairs or strings.
function point(value) {
  if (!value || (Array.isArray(value) && (value.length < 2 || value[0] === '' || value[1] === ''))) return null;
  const lng = Number(value.getLng?.() ?? value.lng ?? value[0]);
  const lat = Number(value.getLat?.() ?? value.lat ?? value[1]);
  return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null;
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

export function routePoints(route) {
  const rides = (route.rides || []).filter(Boolean).flatMap(segmentPoints);
  if (rides.length >= 2) return rides;
  const path = segmentPoints(route);
  if (path.length >= 2) return path;
  return [point(route.origin), point(route.destination)].filter(Boolean);
}

export function formatDuration(seconds) {
  if (!seconds) return '暂无数据';
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return (hours ? hours + '小时' : '') + (minutes % 60 ? minutes % 60 + '分钟' : '');
}

function straightLineKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function routeSummary(places) {
  const segments = places.slice(0, -1);
  const hasDistance = segments.every(p => p.segment?.meters > 0);
  const hasDuration = segments.every(p => p.segment?.seconds > 0);
  const totalKm = segments.reduce((sum, p, index) =>
    sum + (hasDistance ? p.segment.meters / 1000 : straightLineKm(p, places[index + 1])), 0);
  const seconds = hasDuration ? segments.reduce((sum, p) => sum + p.segment.seconds, 0) : 0;
  return {totalKm, seconds, distanceLabel: hasDistance ? '路线总里程' : '直线距离合计'};
}
