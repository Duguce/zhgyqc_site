// The painted shadow and the folded surface share this signed cross-section.
export const pleatAxis=t=>-.23+.51*t-.065*Math.sin(5*t);

// The tie atlas runs from the tucked root to the free end. Use it
// for skinning and flutter so a resculpt cannot loosen the knot.
export const tieLength=(mesh,i)=>(mesh.geometry.attributes.uv.getY(i)-.504)/.488;
