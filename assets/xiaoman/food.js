// All snacks share the same two-bite mask. Keep the silhouette legible at 12px.
const leaf = '<path d="M0-68Q-1-134 74-126Q65-73 0-68" fill="#74ad51" stroke="#406d45"/>';
const shine = '<path d="M-63-13q3-23 26-30" fill="none" stroke="#fff4ce" stroke-width="14"/>';
const treats = {
  strawberry: `
    <path d="M0-77C-151-128-132 49-7 119Q1 124 8 119C140 34 137-115 0-77Z" fill="#f04652"/>
    <path d="M-83-93L-18-90L5-133L25-90L92-90L47-66L60-35L0-60L-42-34L-39-70Z" fill="#80b648" stroke="#46753e"/>
    <path d="M-50-16v5M6-8v6M59-18v5M-24 40v5M29 39v4M3 81v4" stroke="#ffe490" stroke-width="13"/>`,
  cherries: `
    <path d="M-65 27Q-4-39 3-107Q52-61 62 24" stroke="#536f36" fill="none"/>${leaf}
    <circle cx="-56" cy="36" r="62" fill="#df3348"/><circle cx="58" cy="42" r="61" fill="#f65251"/>
    <path d="M-90 26l13-14M31 26l14-12" stroke="#ffdfbc" stroke-width="15"/>`,
  sakura: `
    <path d="M0 86C-158 93-122-92 4-103C125-102 156 92 0 86Z" fill="#ffbbcf"/>
    <path d="M-114-5Q-65 74 117 16Q72 143-76 85Z" fill="#739c54" stroke="#436a41"/>
    <path d="M-108 7L63 59" stroke="#cad98b"/>${shine}`,
  watermelon: `
    <path d="M0-122L131 39Q5 179-131 39Z" fill="#57ae65" stroke="#307350"/>
    <path d="M0-119L110 26Q0 142-110 26Z" fill="#fc5261" stroke="#fff1af" stroke-width="14"/>
    <path d="M0-52v8M-43 7v9M43 7v9M0 37v6" stroke="#522f3c" stroke-width="14"/>`,
  iceCream: `
    <path d="M-72-4H72L10 129H-8Z" fill="#efa455"/>
    <path d="M-40 29L12 83M40 29L-11 83" stroke="#ba6b35"/>
    <path d="M-84-23Q-90-123 0-125Q82-121 84-23Q108 12 72 18Q45 16 42 7Q16 32-14 9Q-49 46-60 13Q-104 22-84-23" fill="#ffdddb"/>
    <path d="M-45-52l13-14M21-78l13 15M-2-32l17-3" stroke="#db7376" stroke-width="14"/>`,
  lemonade: `
    <path d="M20-8L44-116L81-133" fill="none" stroke="#3c958e" stroke-width="17"/>
    <path d="M-92-69H90L65 111H-65Z" fill="#ffcc4b" stroke="#54899c"/>
    <path d="M-86-60H84L77-7Q53-25 0-9Q-42 3-78-13Z" fill="#c5f5ff" stroke="none"/>
    <circle cx="-66" cy="-68" r="48" fill="#ffdf61" stroke="#fff8dc"/>
    <path d="M-64-103v70M-97-68h65M-42 13l6 61" stroke="#fff9da" stroke-width="11"/>`,
  chestnut: `
    <path d="M-92 64Q-148-4-35-94L-7-127Q154-20 91 66Z" fill="#a54f29"/>
    <path d="M-95 54Q-17 11 99 52Q83 121-9 111Q-98 106-95 54" fill="#f8be65"/>${shine}`,
  apple: `
    <path d="M0-69C-160-141-132 121-20 104L0 98C127 150 145-140 0-69Z" fill="#e94a3b"/>
    <path d="M1-53l-20-72" stroke-width="16"/>${leaf}${shine}`,
  mooncake: `
    <path d="M-48-96Q0-140 48-96Q116-97 106-38Q147 3 105 44Q99 109 46 99Q0 142-46 99Q-107 107-105 44Q-145 0-106-38Q-110-97-48-96Z" fill="#e98d30"/>
    <circle r="77" fill="#ffbf55" stroke="#a75422" stroke-width="12"/>
    <path d="M12-48A51 51 0 1 0 46 21Q-11 25 12-48" fill="#a75422" stroke="none"/>`,
  sweetPotato: `
    <path d="M-120 79Q-88-111 40-117Q141-113 83 8Q9 135-120 79Z" fill="#9c4150"/>
    <path d="M-94 48Q-40-86 39-102Q119-113 56-18Q1 40-94 48Z" fill="#ffbd3b" stroke="#ffea87"/>
    <path d="M-50 86l24-9M32 29l11-10" stroke="#ff9787"/>`,
  tanghulu: `
    <path d="M0-99V141" stroke="#b17732" stroke-width="15"/>
    ${[-84, -8, 68].map(y => `<circle cy="${y}" r="46" fill="#ea3f31"/><path d="M-23 ${y-8}l11-14" stroke="#fff2c5" stroke-width="14"/>`).join('')}`
};

let cookie;
export function food(serving, name) {
  cookie ??= serving.innerHTML;
  serving.innerHTML = name === 'cookie' ? cookie :
    `<g stroke="#833d2a" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">${treats[name]}</g>`;
}
