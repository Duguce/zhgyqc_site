# Third-party notices

## Template heritage

The base styles, navigation, and figure shortcode include work derived from
[Hongtao Hao](https://hongtaoh.com/)’s personal site theme. Its credits include Yihui Xie (hugo-xmin and bookdown), Jonathan Rutheiser
(Lithium), Xiangming (typo.css), Zachary Betz and Daijiang Li.

The MIT License (MIT)

Copyright (c) 2021 Hongtao Hao

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## MathJax

The [MathJax 3.2.2 npm package](https://www.npmjs.com/package/mathjax/v/3.2.2)
provides the unmodified `es5/tex-mml-chtml.js` renderer
([Apache 2.0](assets/mathjax/3.2.2/LICENSE.txt)) and TeX WOFF fonts
([SIL Open Font License](assets/mathjax/3.2.2/FONT-LICENSE.txt)).

## Typefaces and icons

The bundled fonts and icon glyphs retain their original SIL Open Font
Licenses. See [font credits and licenses](static/fonts/README.txt).

## Article discussions

The comment parser uses the browser ESM build of
[markdown-it 15.2.2](https://www.npmjs.com/package/markdown-it/v/15.2.2).
Its source map reference is omitted. The [local module](assets/js/article/vendor/markdown-it-15.2.2.mjs)
contains the MIT and BSD notices for the parser and bundled dependencies.

Syntax highlighting uses the ES modules from
[@highlightjs/cdn-assets 11.13.0](https://www.npmjs.com/package/@highlightjs/cdn-assets/v/11.13.0).
The core and the individual grammars are distributed under the
[BSD 3-Clause license](assets/js/article/vendor/highlight-11.13.0/core.js).
