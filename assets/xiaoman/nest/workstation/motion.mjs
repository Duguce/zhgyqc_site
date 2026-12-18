import { smooth } from '../floor.mjs';

// Light precedes glass. Sample the same poses in reverse on dismissal,
// even when Escape arrives before the frame has unfolded.
export function projection(t) {
  const ease = (a,b) => smooth((t-a)/(b-a));
  const duck = ease(.04,.41)-ease(.57,.96);
  return {
    shift:ease(0,.76), power:ease(0,.24), beam:ease(.14,.41),
    spread:ease(.18,.69), rise:ease(.23,.96), opacity:ease(.22,.46), content:ease(.5,.88),
    duck, side:t >= .5, left:1-ease(.03,.25)+ease(.74,.93),
    right:1-ease(.09,.31)+ease(.8,.99)
  };
}
