// Positions are relative to the center of the pet, in pet widths. Only retain
// the last point and accumulated turns. No pointer data goes into storage.
export function pointerGestures(random = Math.random) {
  let stroke, lobeL, lobeR, notch, tip, orbit, start, tail, tailTurns, away;
  let last, zone, since, sweep, pivot, direction, turns, turnAt, rush;
  let next = 0, previous = 0, angle, spin;
  const cooldown = new Map();
  function clear() {
    last = zone = rush = stroke = tail = null;
    away = false;
    tailTurns = orbit = 0;
    lobeL = lobeR = 1;
    notch = -Infinity;
    tip = -1;
    sweep = turns = direction = 0;
  }
  clear();

  function point(x, y, ms, mirror) {
    const r = Math.hypot(x, y);
    if (r > 2.35) return clear();
    const dt = last ? ms - last.ms : Infinity;
    if (dt > 360 && last) {
      const hold = zone;
      clear();
      zone = hold;
    }
    away = false;
    const side = mirror ? -x : x;
    if (Math.abs(x) > .24 || y > .12) stroke = null;
    else if (y < -.33 && !stroke) stroke = { ms, y };
    if (side > .2 && side < .78 && y > .04 && y < .44) {
      if (!tail) tail = { side, sign: 0, ms };
      const dx = side - tail.side;
      if (Math.abs(dx) > .14) {
        if (tail.sign === -Math.sign(dx)) tailTurns++;
        tail.side = side;
        tail.sign = Math.sign(dx);
      }
    } else { tail = null; tailTurns = 0; }
    if (!last || ms - start > 3000 || r > 1.3 || r < .1) {
      start = ms;
      orbit = 0;
      lobeL = lobeR = 1;
      notch = -Infinity;
      tip = -1;
    }
    if (x < -.22) lobeL = Math.min(lobeL, y);
    else if (x > .22) lobeR = Math.min(lobeR, y);
    else if (Math.abs(x) < .12) {
      if (y < 0) notch = Math.max(notch, y);
      tip = Math.max(tip, y);
    }
    const nose = Math.hypot(x, y + .018) <= .135;
    const forehead = Math.abs(x) <= .27 && y < -.19 && y > -.47;
    const area = nose ? 'sneeze' : forehead ? 'nuzzle' : side < -.29 && side > -.59 && y > .06 && y < .36 ? 'spread' : null;
    if (area !== zone) {
      since = null;
      zone = area;
    }
    if (last && dt > 0) {
      const angle = Math.atan2(last.x * y - last.y * x, last.x * x + last.y * y);
      if (Math.abs(angle) < 1.2) orbit += angle;
      if (r > .34 && last.r > .34 && r < 1.32 && Math.abs(angle) < 1.2) sweep += angle;
      else sweep = 0;
      if (Math.abs(y) < .52 && Math.abs(last.y) < .52) {
        if (ms - turnAt > 470) {
          direction = turns = 0;
          pivot = last.x;
          turnAt = last.ms;
        }
        const step = x - pivot;
        if (Math.abs(step) > .62 && Math.abs(step) > (ms - turnAt) * .003) {
          if (direction === -Math.sign(step)) turns++;
          direction = Math.sign(step);
          turnAt = ms;
          pivot = x;
        }
      } else turns = direction = 0;
      if (last.r >= .78 && r < .78 && (last.r - r) / dt > .014) rush = true;
    } else if (!last) {
      pivot = x;
      turnAt = ms;
    }
    last = { x, y, ms, r };
  }

  function react({ action, time }, idle = false) {
    // Leaving reduced motion starts a fresh visible-time clock.
    if (time < previous) {
      cooldown.clear();
      next = 0;
      clear();
    }
    previous = time;
    if ((!idle && action && action !== 'curious') || time < next) return clear();
    if (!last) return;
    since ??= time;
    let name;
    if (away) name = 'seek';
    else if (Math.abs(orbit) > 5.1 && notch < 0 && tip > .35 &&
      Math.max(lobeL, lobeR) < notch - .115) name = 'heart';
    else if (stroke && last.y - stroke.y >= .32 && last.ms - stroke.ms > 290 &&
      last.ms - stroke.ms < 1550) name = 'bow';
    else if (tailTurns >= 2 && last.ms - tail.ms < 1250) name = 'chase';
    else if (Math.abs(sweep) > 5.15) {
      name = 'circle';
      angle = Math.atan2(last.y, last.x);
      spin = Math.sign(sweep);
    } else if (turns >= 2) name = 'swat';
    else if (zone && time - since >= (zone === 'sneeze' ? 1.65 : .88)) {
      name = zone;
    } else if (rush === true) {
      rush = time + .17;
    } else if (rush && time >= rush) {
      rush = null;
      if (!turns && last.r < .78 && random() < .23) name = 'startle';
    }
    if (!name) return;
    clear();
    if (time < (cooldown.get(name) || 0)) return;
    cooldown.set(name, time + (name === 'sneeze' ? 26 : name === 'startle' ? 35 : 9));
    next = time + 3.4;
    return name;
  }
  function depart() {
    if (last?.r < 1.35) away = true;
    else clear();
  }
  return { point, clear, react, depart, get angle() { return angle; }, get direction() { return spin; } };
}
