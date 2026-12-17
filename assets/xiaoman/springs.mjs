// Analytic solution of a damped spring, including velocity. Unlike a frame
// lerp, it remains bounded after a slow frame and preserves momentum on reversal.
export function springs() {
  const joints = new Map();
  let last, dt;
  function begin(t) {
    if (t < last) joints.clear();
    dt = Math.min(.25, t - last || 0);
    last = t;
  }
  function follow(key, goal, rate, damping = .76) {
    let v = joints.get(key);
    if (!v) {
      joints.set(key, { x: goal, speed: 0 });
      return goal;
    }
    const k = damping * rate, w = rate * Math.sqrt(1 - damping * damping);
    const a = Math.exp(-k * dt), b = Math.sin(w * dt) / w, c = Math.cos(w * dt);
    const x = v.x - goal;
    v.x = goal + a * (x * c + (v.speed + k * x) * b);
    v.speed = a * (v.speed * c - (k * v.speed + rate * rate * x) * b);
    return v.x;
  }
  return { begin, follow };
}
