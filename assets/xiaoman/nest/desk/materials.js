// Both views light the same physical props. A response is finite so a
// stationary pointer never leaves a glowing target behind.
export function materialFeedback(room) {
  const materials = [
    ['.lamp,.task-light','.brass'], ['.desk-camera,.camera','.lens'],
    ['.book,.journal','.page-corner'], ['.folder,.binder','.glass-panel'],
    ['.letter,.mail','.wax'], ['.tea','.cup']
  ];
  const effects = new Map();
  for (const [controls,material] of materials) {
    const prop = room.querySelector(material);
    for (const control of room.querySelectorAll(controls)) effects.set(control,prop);
    prop.addEventListener('animationend',() => prop.classList.remove('catchlight'));
  }
  let timer;
  for (const [control,prop] of effects) {
    const illuminate = () => {
      clearTimeout(timer);
      if (room.hasAttribute('data-moving') || control.closest('[inert]')) return;
      prop.classList.add('catchlight');
    };
    control.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse') timer = setTimeout(illuminate,90);
    });
    control.addEventListener('pointerleave', () => clearTimeout(timer));
    control.addEventListener('pointerdown',illuminate);
    control.addEventListener('focus',() => { if (control.matches(':focus-visible')) illuminate(); });
    control.addEventListener('click',illuminate);
  }
}
