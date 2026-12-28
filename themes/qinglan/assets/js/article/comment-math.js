import { whenVisible } from './comment-visibility.js';

// TeX here is reader input. Use an explicit subset even on articles whose
// own MathJax instance enables more packages and mutable macros.
const commands = new Set((
  'alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi ' +
  'pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega ' +
  'Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega ' +
  'frac tfrac dfrac binom sqrt root overline underline underbrace overbrace ' +
  'hat widehat bar tilde widetilde vec dot ddot dots cdots ldots vdots ddots ' +
  'lim liminf limsup inf sup min max arg sin cos tan cot sec csc arcsin arccos arctan ' +
  'sinh cosh tanh exp log ln lg mod bmod pmod gcd det dim ker deg ' +
  'mathcal mathbb mathbf mathit mathrm mathsf mathtt boldsymbol text textrm textbf textit operatorname ' +
  'sum prod coprod int iint iiint oint bigcup bigcap bigoplus bigotimes bigvee bigwedge ' +
  'partial nabla infty emptyset varnothing forall exists neg lnot top bot hbar ell ' +
  'pm mp times div cdot ast star circ bullet otimes odot oplus cap cup subset subseteq ' +
  'supset supseteq setminus in notin ni land lor wedge vee perp parallel angle triangle ' +
  'le leq ge geq neq ne approx sim simeq equiv propto ll gg prec succ cong mid not ' +
  'to gets mapsto rightarrow leftarrow leftrightarrow Rightarrow Leftarrow Leftrightarrow ' +
  'longrightarrow longleftarrow implies iff uparrow downarrow ' +
  'left right big Big bigg Bigg langle rangle lbrace rbrace lvert rvert lVert rVert vert Vert ' +
  'lfloor rfloor lceil rceil quad qquad limits nolimits displaystyle textstyle begin end'
).split(' '));

export function allowedTeX(tex) {
  if (!tex || tex.length > 768 || /[\x00-\x08\x0b-\x1f]|\^\^/.test(tex)) return false;
  // Bound alignment cost and disallow arbitrary extra row heights.
  if (/\\\\\s*\[/.test(tex) || tex.split('&').length > 65 ||
    tex.split('\\\\').length > 21 || tex.split('\\begin').length > 5) return false;
  let depth = 0, count = 0;
  for (const m of tex.matchAll(/\\([A-Za-z]+|[\s\S]?)|[{}#%]/g)) {
    if (m[0] === '{') { if (++depth > 12) return false; }
    else if (m[0] === '}') { if (--depth < 0) return false; }
    else {
      if (!m[1] || ++count > 90 || !(commands.has(m[1]) || /^[\\!,:; {}|_$&#%]$/.test(m[1]))) return false;
      if (m[1] === 'begin' || m[1] === 'end') {
        const rest = tex.slice(m.index + m[0].length);
        if (!/^\{(?:[bpBvV]?matrix|cases|aligned|gathered|split)\}/.test(rest)) return false;
      }
    }
  }
  return depth === 0;
}

const delimiters = new Map([['$$', '$$'], ['$', '$'], ['\\(', '\\)'], ['\\[', '\\]']]);

// Tokenize before Markdown escapes, so underscores and asterisks in TeX
// keep their original meaning. Backticks and fenced code remain literal.
export function mathRule(state, silent) {
  const { src, pos, posMax } = state;
  const open = /^(?:\${1,2}|\\(?:\(|\[))/.exec(src.slice(pos, pos + 2))?.[0];
  if (!open) return false;
  const close = delimiters.get(open);
  const from = pos + open.length;
  const display = open === '$$' || open === '\\[';
  if (open === '$' && /\s/.test(src[from])) return false;
  const sample = src.slice(from, Math.min(from + 772, posMax));
  let end = sample.indexOf(close);
  while (end > 0 && sample[end - 1] === '\\') end = sample.indexOf(close, end + close.length);
  if (end <= 0) return false;
  const content = sample.slice(0, end);
  if (!display && content.includes('\n')) return false;
  if (open === '$' && (/\s$/.test(content) || /\d/.test(src[from + end + 1]))) return false;
  if (!silent) {
    const token = state.push('qc_math', '', 0);
    token.content = content.trim();
    token.markup = src.slice(pos, from + end + close.length);
    token.block = display;
  }
  state.pos = from + end + close.length;
  return true;
}

let renderer;
async function commentRenderer() {
  let script = document.getElementById('MathJax-script');
  if (!script && !window.MathJax?.startup?.promise) {
    const source = document.querySelector('.scholar-comments')?.dataset.commentMath;
    if (!source || !source.startsWith('/mathjax/')) throw new Error('Math renderer unavailable');
    window.MathJax = {
      startup: { typeset: false },
      loader: { paths: { mathjax: '/mathjax/3.2.2' } },
      options: { enableMenu: false },
      chtml: { scale: 0.96, fontURL: '/mathjax/3.2.2/output/chtml/fonts/woff-v2' }
    };
    script = document.createElement('script');
    script.id = 'MathJax-script';
    script.src = source;
    document.head.append(script);
  }
  if (!window.MathJax?.startup?.promise) {
    await new Promise((resolve, reject) => {
      script.addEventListener('load', resolve, { once: true });
      script.addEventListener('error', reject, { once: true });
    });
  }
  const { startup } = window.MathJax;
  await startup.promise;
  // Reuse only the output font cache. No autoload, require, newcommand, HTML
  // or macro definitions from the article. Never scan or re-typeset its DOM.
  const tex = new startup.constructors.tex({
    packages: ['base', 'ams'], maxBuffer: 1536, maxMacros: 120,
    formatError(_jax, error) { throw error; }
  });
  return startup.handler.create(document, {
    InputJax: tex, OutputJax: startup.output, enableMenu: false
  });
}

export function mathNode(content, raw, display, zh) {
  const node = document.createElement('span');
  node.className = display ? 'qc-math qc-display' : 'qc-math';
  if (display) {
    node.tabIndex = 0;
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', zh ? '公式' : 'Equation');
  }
  node.append(raw);
  if (!allowedTeX(content)) return node;
  whenVisible(node, async () => {
    try {
      if (!renderer) renderer = commentRenderer();
      const math = await renderer;
      if (!node.isConnected) return;
      const output = math.convert(content, { display });
      if (output.querySelector('mjx-merror, a, img, script, [href], [src]')) return;
      math.addStyleSheet();
      node.replaceChildren(output);
    } catch { /* Keep the original expression when the module or TeX fails. */ }
  });
  return node;
}
