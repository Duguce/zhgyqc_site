<p align="center">
  <a href="https://zhgyqc.site/moments/2026-08-23-beihai-park-stroll/"><img src=".github/beihai.svg" width="100%" alt="From Day to Dusk at Beihai Park — a photo journal from Beijing"></a>
</p>

<h1 align="center">
  <img src="themes/hugo-ht/static/media/logo.svg" alt="" width="32" height="32" align="absmiddle">
  Qingchen Yu
</h1>

<p align="center">Research on language models, essays in Chinese, and a photo journal.</p>

<p align="center">
  <a href="https://zhgyqc.site/"><img src="https://img.shields.io/badge/%F0%9F%8C%90_Website-zhgyqc.site-377bad?style=flat&amp;labelColor=364b60" alt="Website"></a>
  <a href="https://gohugo.io/"><img src="https://img.shields.io/badge/Built_with-Hugo-c34877?style=flat&amp;labelColor=364b60&amp;logo=hugo&amp;logoColor=white" alt="Built with Hugo"></a>
  <a href="https://github.com/Duguce/zhgyqc_site/blob/master/LICENSE"><img src="https://img.shields.io/badge/License-CC_BY--SA_4.0-287f74?style=flat&amp;labelColor=364b60&amp;logo=creativecommons&amp;logoColor=white" alt="License"></a>
  <a href="https://vercel.com/"><img src="https://img.shields.io/badge/Deployed_on-Vercel-202731?style=flat&amp;labelColor=364b60&amp;logo=vercel&amp;logoColor=white" alt="Deployed on Vercel"></a>
  <a href="https://github.com/Duguce/zhgyqc_site"><img src="https://img.shields.io/badge/Source-GitHub-181717?style=flat&amp;labelColor=364b60&amp;logo=github&amp;logoColor=white" alt="Source Code"></a>
</p>

## Quick start

Install [Hugo Extended 0.128.0](https://github.com/gohugoio/hugo/releases/tag/v0.128.0), Git, and Make.

```sh
git clone https://github.com/Duguce/zhgyqc_site.git
cd zhgyqc_site
make serve
```

Open [localhost:1313](http://localhost:1313/) or preview [rain](http://localhost:1313/?weather=rain) and [snow](http://localhost:1313/?weather=snow&temp=-8). Use `make serve DRAFTS=false` for published posts only.

## Where to edit

<div align="center">

| Area | Content | Code |
| :---: | :---: | :---: |
| Home | [Bio](content/_index.md) · [CV](data/home.yaml) · [Papers](data/publications.yaml) | [Profile](layouts/partials/home-profile.html) · [Records](layouts/partials/home-records.html) |
| Writing | [Blog](content/blogs/) · [Moments](content/moments/) | [Cards](layouts/partials/article/card.html) · [Reader](layouts/partials/article/single.html) |
| Photos | [Images](content/photos/) · [Groups](content/photos/_index.md) | [Grid](layouts/photos/list.html) · [Viewer](assets/js/photo-wall.js) |
| Theme | [Tokens](assets/css/tokens.css) · [Fonts](assets/css/webfonts.css) | [Layouts](layouts/) · [Toggle](assets/js/theme.js) |
| Weather | [City settings](config.toml) | [API](api/weather.py) · [Effects](assets/js/weather-motion.js) |

</div>

## Build and verify

```sh
make build    # Generate public/
make verify   # Build and check
make test     # Run unit tests
```

Verification requires Python 3. Tests also use Node.js 18+. No npm install is needed.

---

<p align="center">
  © Qingchen Yu · <a href="LICENSE">CC BY-SA 4.0</a><br>
  <a href="themes/hugo-ht/LICENSE.md" title="hugo-ht and derivatives">hugo-ht (MIT)</a> · <a href="static/fonts/">Font licenses</a>
</p>
