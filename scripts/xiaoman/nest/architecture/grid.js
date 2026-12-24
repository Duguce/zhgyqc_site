// Survey in metres along the gable wall. The doorway fills the second
// bay. The end posts return around the corners of the plaster face.
export const wallBays=[0,1.84,3.76,5.58,7.42];
// The ceiling battens and rear posts share centre lines. Keep the reveal
// widths available to the offline bounce / contact-light bake as well.
export const span=8.84/5, tieHalf=.106, battenHalf=.052, frameWidth=.069;
export const doorZ=(wallBays[1]+wallBays[2])/2;
export const gablePosts=[.08,wallBays[3],7.39];
export const gableTrim=[.755,4.825,6.197];
export const valleyPosts=[1.92,3.34,4.34];
export const transom={width:wallBays[2]-wallBays[1]-.21,base:3.135,top:3.655};
