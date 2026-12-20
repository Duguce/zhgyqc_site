// The controller owns priority, duration, interruptibility, props and memory.
// Each entry describes the companion's physical response to that same cue.
const groups = [
  ['Stand', '', 'Calm', 'menu drag land breath blink wake'],
  ['Stand', 'Spread', 'Curious', 'fly spread breeze fan windCatch'],
  ['Stand', 'Swish', 'Happy', 'tail wag happy play'],
  ['Stand', 'Listen', 'Curious', 'tilt curious notice glance return'],
  ['Stand', 'Shake', 'Surprised', 'tumble shake gust startle'],
  ['Stand', 'Pet', 'Happy', 'pet heart'],
  ['Stand', 'Nuzzle', 'Shy', 'nuzzle shy hug'],
  ['Stand', 'Feed', 'Happy', 'feed'],
  ['Stand', 'Sneeze', 'Surprised', 'sneeze'],
  ['Stand', 'Wave', 'Happy', 'catch swat leaf snowball farewell'],
  ['Stand', 'Shuffle', 'Curious', 'circle chase seek twirl'],
  ['Stand', 'Jump', 'Happy', 'vault'],
  ['Stand', 'Sniff', 'Curious', 'inspect probe blossoms petal flake'],
  ['Observe', 'Listen', 'Curious', 'butterfly rainbow fireflies gold scan'],
  ['Observe', 'Nuzzle', 'Shy', 'scarf bow leafCrown'],
  ['Sit', 'Listen', 'Curious', 'study reading moon moonlit stargaze wish'],
  ['Sit', 'Wash', 'Calm', 'wipe tidy'],
  ['Sit', 'Groom', 'Calm', 'groom preen'],
  ['Sit', 'Wave', 'Happy', 'maple snowPal'],
  ['Sit', 'Lick', 'Happy', 'sated'],
  ['Sit', 'Listen', 'Sad', 'shield shelter dim'],
  ['Lie', 'Nuzzle', 'Happy', 'sunbathe cuddle melt'],
  ['Lie', 'Yawn', 'Drowsy', 'windDown evening yawn'],
  ['Curl', '', 'Drowsy', 'sleep dream snackDream bundle'],
  ['Stretch', '', 'Calm', 'stretch']
];
export const repertoire = Object.fromEntries(groups.flatMap(([pose,gesture,mood,names]) =>
  names.split(' ').map(name=>[name,{pose,gesture,mood}])));
// Keep the supporting paws at the rail. A floor grooming reach puts
// the wrist behind the lip and leaves only the toes visible at the nose.
const seated = new Map([['Jump',''],['Lick','Swish'],['Wash','Nuzzle'],['Groom','Nuzzle']]);
export function response(state, desk, walking) {
  const cue = repertoire[state.action];
  if (walking) return {pose:'Stand',gesture:'',mood:'Calm'};
  if (desk) return {pose:'Stand',gesture:seated.get(cue?.gesture)??cue?.gesture,mood:cue?.mood||'Calm'};
  if (cue) return cue;
  return {pose:state.rest>.85?'Sit':'Stand',mood:'Calm'};
}
