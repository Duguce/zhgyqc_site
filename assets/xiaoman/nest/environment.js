// The pane and the interior share decoded pixels. An artwork-specific alpha
// mask keeps light off the woodwork, bell, ceramics and branches.
export function windowLayer(room, visit) {
  const backdrop = room.querySelector('picture');
  const view = backdrop.cloneNode(true);
  view.className = 'view';
  view.setAttribute('aria-hidden','true');
  backdrop.after(view);
  // Only the soft central plane moves. The sill and the lattice stay fixed.
  const ridge = backdrop.cloneNode(true);
  ridge.className = 'ridge';
  view.after(ridge);
  ridge.setAttribute('aria-hidden','true');
  room.classList.toggle('haze', visit.fog || visit.rain || visit.cloudy || visit.snow);
  return ridge.querySelector('img');
}
