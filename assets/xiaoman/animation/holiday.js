// These pieces live on the face, so all head movements and mirroring carry
// them along. The transient celebration sits in the character's own space.
const hat = `
  <path d="M371 272C405 110 514 46 637 91Q767 120 830 247L776 256Q721 200 657 207L729 292Z" fill="url(#scarfRed)" stroke="#70262c"/>
  <path d="M650 201Q683 153 735 161Q681 164 692 211L710 256L593 232Z" fill="#912237" stroke="none"/>
  <path d="M426 184Q501 79 621 106Q518 99 455 189Z" fill="#ffab7c" stroke="none"/>
  <path d="M367 248Q354 217 401 214Q418 190 448 201Q480 173 510 187Q558 166 585 188Q634 175 658 207Q688 200 707 230Q753 226 746 272Q772 328 716 334Q671 304 649 313Q566 279 489 301Q449 292 418 318Q348 351 355 289Q335 261 367 248Z" fill="url(#fur)" stroke="#623439"/>
  <path d="M372 280Q391 306 432 282Q526 248 608 273Q661 275 692 297Q730 317 740 285Q744 321 712 324Q661 295 644 304Q563 270 482 293Q449 283 409 313Q368 329 372 280" fill="#e7bfae" stroke="none"/>
  <g id="puff">
    <path d="M772 227Q787 196 817 211Q860 195 868 233Q901 255 877 283Q875 319 837 312Q800 341 778 302Q743 301 751 271Q727 239 772 227" fill="url(#fur)" stroke="#63404a"/>
    <path d="M769 275Q819 315 873 264Q871 306 833 301Q794 326 769 275" fill="#ebcbbb" stroke="none"/>
  </g>
  <path d="M423 271Q368 269 366 230Q411 220 423 271Q424 226 467 224Q470 265 423 271" fill="#45866a" stroke="#205447"/>
  <circle cx="423" cy="270" r="19" fill="url(#ruby)" stroke="#902638"/>`;

const crown = `
  <path d="M392 293L352 151L460 208L548 113L634 196L738 139L702 299Q565 232 392 293Z" fill="url(#honey)" stroke="#894515"/>
  <path d="M420 264L392 199L477 236L548 157L624 230L702 182L677 260Q540 205 420 264Z" fill="url(#navy)" stroke="#ad641c"/>
  <path d="M365 299Q547 209 726 298" stroke="#995027" stroke-width="42" fill="none"/>
  <path d="M365 297Q547 207 726 296" stroke="#ffcf57" stroke-width="28" fill="none"/>
  <path d="M548 22L580 101L669 111L600 170L620 254L548 211L474 254L491 170L425 111L514 101Z" fill="url(#honey)" stroke="#894515"/>
  <path d="M548 46L548 146L454 120L524 115ZM548 146L604 227L548 196L492 228Z" fill="#fff6b5" stroke="none"/>
  <circle cx="548" cy="148" r="27" fill="url(#ruby)" stroke="#ffeb86"/>
  <circle cx="352" cy="151" r="20" fill="#ffdb69" stroke="#945124"/>
  <circle cx="738" cy="139" r="20" fill="#ffdb69" stroke="#945124"/>`;

const parcel = `
  <g fill="url(#scarfRed)" stroke="#802a31" stroke-width="9">
    <rect x="253" y="966" width="614" height="237" rx="23"/>
    <path d="M258 997H861V1058H258" fill="#831936" stroke="none" opacity=".55"/>
    <path d="M516 972H604V1204H516Z" fill="url(#honey)"/>
    <g id="lidGift">
      <rect x="228" y="907" width="664" height="102" rx="17" fill="#307563" stroke="#213e43"/>
      <path d="M560 913C366 906 402 763 517 837L560 890Q623 771 689 846Q710 894 560 913Z" fill="none" stroke="#ffcb54" stroke-width="34"/>
      <rect x="503" y="886" width="114" height="123" rx="16" fill="url(#honey)"/>
    </g>
  </g>`;

function burst(color) {
  return '<g stroke-linecap="round" stroke-width="22" stroke="' + color + '">' +
    Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${45 * i})" d="M0-69V-121"/>`).join('') + '</g>';
}

export function dress(root, holiday) {
  const christmas = holiday === 'christmas';
  const get = id => root.getElementById(id);
  get('faceBase').insertAdjacentHTML('beforeend', '<g id="headpiece">' + (christmas ? hat : crown) + '</g>');
  get('xiaoman').insertAdjacentHTML('beforeend', '<g id="celebrate" opacity="0">' +
    (christmas ? parcel : burst('#ffb32f') + burst('#fa8174') + burst('#f3cd59')) + '</g>');
  const fx = get('celebrate'), hatNode = get('headpiece');
  function hide() {
    fx.setAttribute('opacity', 0);
    if (christmas) get('puff').removeAttribute('transform');
  }
  function draw(s, hello, { move, rotate, pulse, rise }) {
    if (christmas) {
      const lag = 6 * Math.sin(s.time * 2.4) + 18 * s.trail;
      get('puff').setAttribute('transform', rotate(lag, 795, 212));
    }
    if (hello !== holiday) {
      if (fx.getAttribute('opacity') !== '0') hide();
      return;
    }
    const t = s.time - 1.5;
    fx.setAttribute('opacity', pulse(t, .02, .23, 1.29, .63));
    if (christmas) {
      const pop = pulse(t, .38, .36, .62, .5);
      fx.setAttribute('transform', move(0, 173 * (1 - rise(t, 0, .38)) + 110 * rise(t, 1.62, .53)));
      get('lidGift').setAttribute('transform', move(-355 * pop, -126 * pop) + rotate(27 * pop, 560, 931));
    } else {
      [[75, 172], [1020, 86], [511, -30]].forEach(([x, y], i) => {
        const age = t - i * .42;
        const part = fx.children[i];
        part.setAttribute('opacity', pulse(age, .13, .15, .1, .54));
        part.setAttribute('transform', move(x, y) + 'scale(' + rise(age, .09, .7) + ')');
      });
    }
  }
  return { draw, hide, remove() { fx.remove(); hatNode.remove(); } };
}

export function anniversary(root) {
  let hearts;
  return {
    hide() { hearts?.setAttribute('opacity', 0); },
    draw(s, rig) {
      if (!hearts) {
        root.getElementById('xiaoman').insertAdjacentHTML('beforeend', `
          <defs><path id="heart" d="M0 62C-147-29-41-113 0-51C44-113 143-26 0 62Z" fill="url(#ruby)"/></defs>
          <g id="anniversary" stroke="#963f32" stroke-width="9" stroke-linejoin="round">
            <use href="#heart"/><use href="#heart"/><use href="#heart"/>
          </g>`);
        hearts = root.getElementById('anniversary');
      }
      const u = s.time - 1.5;
      hearts.setAttribute('opacity', 1);
      for (let i = 0; i < 3; i++) {
        const age = u - i * .27, a = rig.rise(age, .07, 1.72);
        const piece = hearts.children[i];
        piece.setAttribute('opacity', rig.pulse(age, .11, .22, .66, .65));
        piece.setAttribute('transform', rig.move([108, 1023, 539][i] + Math.sin(5 * age) * 32, [361, 327, 127][i] - 253 * a)
          + rig.rotate((i - 1) * 14, 0, 0) + 'scale(' + (.48 + a * .72) + ')');
      }
    }
  };
}
