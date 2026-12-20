// The SVG's second gradient stop doubles as the 3D coat's midtone.
export function coatTint(w, side) {
  return w.night ? '#ebeefe' : w.snow || w.fog || w.rain ? '#f4f7fc' :
    Math.abs(side) > .65 ? '#ffe1bf' : '#fff1df';
}
