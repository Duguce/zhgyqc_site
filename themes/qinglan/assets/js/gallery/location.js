export function photoURL(tile) {
  const url = new URL(location.href);
  url.hash = tile ? encodeURIComponent(tile.id) : '';
  return url;
}

export function tileFromLocation(tilesById) {
  try {
    return tilesById.get(decodeURIComponent(location.hash.slice(1)));
  } catch {
    return undefined;
  }
}
