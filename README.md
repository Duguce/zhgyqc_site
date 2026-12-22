<p align="center">
  <a href="https://zhgyqc.site/moments/2026-08-23-beihai-park-stroll/"><img src=".github/beihai.svg" width="100%" alt="From Day to Dusk at Beihai Park — a photo journal from Beijing"></a>
</p>

<h1 align="center">Qingchen Yu</h1>

<p align="center">Language model research, essays in Chinese, and a photo journal.</p>

<p align="center">
  <a href="https://zhgyqc.site/"><img src="https://img.shields.io/badge/%F0%9F%8C%90_Website-zhgyqc.site-377bad?style=flat&amp;labelColor=364b60" alt="Website"></a>
  <a href="https://gohugo.io/"><img src="https://img.shields.io/badge/Built_with-Hugo-c34877?style=flat&amp;labelColor=364b60&amp;logo=hugo&amp;logoColor=white" alt="Built with Hugo"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-CC_BY--SA_4.0-287f74?style=flat&amp;labelColor=364b60&amp;logo=creativecommons&amp;logoColor=white" alt="Content license · CC BY-SA 4.0"></a>
  <a href="https://vercel.com/"><img src="https://img.shields.io/badge/Deployed_on-Vercel-202731?style=flat&amp;labelColor=364b60&amp;logo=vercel&amp;logoColor=white" alt="Deployed on Vercel"></a>
  <a href="https://github.com/Duguce/zhgyqc_site"><img src="https://img.shields.io/badge/Source-GitHub-181717?style=flat&amp;labelColor=364b60&amp;logo=github&amp;logoColor=white" alt="Source Code"></a>
</p>

## Quick start

Install [Hugo Extended 0.128.0](https://github.com/gohugoio/hugo/releases/tag/v0.128.0), Git, and Make. From the repository root, choose a preview.

```sh
make serve    # Personal site
make demo     # Qinglan starter
```

Open [localhost:1313](http://localhost:1313/). On the personal site, try [rain](http://localhost:1313/?weather=rain) or [snow](http://localhost:1313/?weather=snow&temp=-8).

<h2 align="center">Qinglan</h2>

<p align="center">
  A Hugo theme that brings Beijing’s weather and seasons to the Great Wall.
</p>

<p align="center">
  <img src="tests/weather/landscape/spring-dawn.png" width="23%" alt="Spring dawn over the Great Wall">
  <img src="tests/weather/landscape/summer-noon.png" width="23%" alt="Summer noon">
  <img src="tests/weather/landscape/autumn-dusk.png" width="23%" alt="Autumn dusk">
  <img src="tests/weather/landscape/winter-night.png" width="23%" alt="Winter night">
</p>

<p align="center">
  <a href="https://github.com/Duguce/zhgyqc_site/releases/latest"><img src="https://img.shields.io/github/v/release/Duguce/zhgyqc_site?label=Qinglan&amp;labelColor=364b60&amp;color=377bad" alt="Latest Qinglan release"></a>
  <a href="https://github.com/Duguce/zhgyqc_site/actions/workflows/hugo.yml"><img src="https://github.com/Duguce/zhgyqc_site/actions/workflows/hugo.yml/badge.svg?branch=master" alt="Site checks and Pages deployment"></a>
  <a href=".hugo-version"><img src="https://img.shields.io/badge/Hugo_Extended-0.128.0-c34877?style=flat&amp;labelColor=364b60" alt="Hugo Extended 0.128.0"></a>
  <a href="themes/qinglan/LICENSE"><img src="https://img.shields.io/badge/Theme-MIT-287f74?style=flat&amp;labelColor=364b60" alt="Theme license · MIT"></a>
</p>

<p align="center">
  <strong><a href="https://github.com/Duguce/zhgyqc_site/releases/latest/download/qinglan.zip">Download ZIP</a></strong> &nbsp;·&nbsp;
  <a href="themes/qinglan/README.md">Theme settings</a> &nbsp;·&nbsp;
  <a href="starter/README.md">Starter guide</a>
</p>

### Create your own site

Use **`qinglan.zip`** with its [SHA-256 checksum](https://github.com/Duguce/zhgyqc_site/releases/latest/download/qinglan.zip.sha256). The source archives also contain the personal site.

From a local clone, use Python 3.9+ and Make to create a site in a new or empty directory.

```sh
make init SITE=../my-site NAME="Alex Chen" \
  BASE_URL=https://example.org/ CITY=London COUNTRY=GB
cd ../my-site
make doctor
hugo server
```

All settings are optional. Weather starts disabled. See the [starter guide](starter/README.md) for setup.

<details>
<summary><strong>Personal site files</strong></summary>

See the [architecture guide](docs/architecture.md) for content, assets and local checks.

<div align="center">

| Area | Content | Code |
| :---: | :---: | :---: |
| Home | [Bio](content/_index.md) · [Education](data/home.yaml) · [Papers](data/publications.yaml) | [Profile](themes/qinglan/layouts/partials/home-profile.html) · [Records](themes/qinglan/layouts/partials/home-records.html) |
| Writing | [Blog](content/blogs/) · [Moments](content/moments/) | [Cards](themes/qinglan/layouts/partials/article/card.html) · [Reader](themes/qinglan/layouts/partials/article/single.html) |
| Photos | [Images](content/photos/) · [Groups](data/gallery/series.yaml) | [Grid](themes/qinglan/layouts/photos/list.html) · [Viewer](themes/qinglan/assets/js/gallery/photo-wall.js) |
| Theme | [Tokens](themes/qinglan/assets/css/core/tokens.css) · [Fonts](themes/qinglan/assets/css/core/webfonts.css) | [Layouts](themes/qinglan/layouts/) · [Toggle](themes/qinglan/assets/js/core/theme.js) |
| Weather | [City](config.toml) | [API](api/weather.py) · [Effects](themes/qinglan/assets/js/weather/weather-motion.js) |

</div>

</details>

<details>
<summary><strong>Build, test, and export</strong></summary>

```sh
git clone https://github.com/Duguce/zhgyqc_site.git
cd zhgyqc_site

make build            # Build the personal site
make verify           # Check pages, links, and assets
make test             # Run unit tests
make template         # Export dist/qinglan.zip and its SHA-256 checksum
make verify-template  # Build and check the exported starter
make release-check    # Rehearse verification and release notes locally
```

Run these commands from the repository root with Python 3.9+. Tests also use Node.js 18+.
Pushing a `vX.Y.Z` tag publishes the verified starter and checksum after CI passes.

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

The scroll in the Nest features [Shen Zhou’s *Distant View of Tiger Hill from the Canal Mooring*](https://www.clevelandart.org/art/1964.371.1), from *Twelve Views of Tiger Hill, Suzhou*. The Cleveland Museum of Art, Leonard C. Hanna Jr. Fund, 1964.371.1 (CC0).

The [MIT License](themes/qinglan/LICENSE) covers the theme, starter, examples, archetypes, and weather API.

</details>

---

<p align="center">
  © Qingchen Yu · <a href="LICENSE">CC BY-SA 4.0</a><br>
  <a href="themes/qinglan/LICENSE">Qinglan · MIT</a> · <a href="themes/qinglan/THIRD_PARTY_NOTICES.md">Notices</a> · <a href="themes/qinglan/static/fonts/">Fonts</a>
</p>
