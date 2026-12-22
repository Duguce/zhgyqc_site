// Follow the camera's independent group order. Remaining photos keep their original
// publication/rank order, including photos outside a named group.
export function sequence({frames,groups,landscape,portrait},tall) {
  const rest = new Map(frames.map(({id,key})=>[id,key]));
  const result = [];
  for (const group of tall ? portrait : landscape) {
    for (const key of [groups[group]].flat(Infinity)) {
      for (const [id,name] of rest) {
        if (name !== key) continue;
        rest.delete(id);
        result.push(id);
        break;
      }
    }
  }
  return result.concat([...rest.keys()]);
}

// The cursor can get ahead of the LCD during a fast spin. Commit only a
// decoded photo, and keep its link and counter together at all times.
export function roll(ids,start,load,show) {
  let current = ids.indexOf(start);
  let requested = current;
  let serial = 0;
  return {
    async step(delta) {
      const token = ++serial;
      requested = ((requested+delta)%ids.length+ids.length)%ids.length;
      if (requested === current) return show(current);
      let image;
      try { image = await load(ids[requested]); }
      catch {
        if (serial !== token) return;
        requested = current;
        return show(current,null,true);
      }
      if (serial !== token) return;
      current = requested;
      show(current,image);
    },
    cancel() { serial++; }
  };
}
