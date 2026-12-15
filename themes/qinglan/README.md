<p align="center">
  <img src="images/seasons.svg" width="100%" alt="A mountain lake from spring dawn to a snowy winter night">
</p>

<h1 align="center">Qinglan</h1>

<p align="center">A personal homepage shaped by weather and seasons.</p>

<p align="center">
  <a href="https://github.com/gohugoio/hugo/releases/tag/v0.128.0"><img src="https://img.shields.io/badge/Hugo_Extended-0.128.0-c34877?style=flat&amp;labelColor=364b60&amp;logo=hugo&amp;logoColor=white" alt="Hugo Extended 0.128.0"></a>
  <a href="data/qinglan/"><img src="https://img.shields.io/badge/Labels-EN_%C2%B7_ZH-377bad?style=flat&amp;labelColor=364b60" alt="English and Chinese labels"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-287f74?style=flat&amp;labelColor=364b60" alt="MIT License"></a>
</p>

<p align="center">
  <a href="images/desktop.png"><img src="images/desktop.png" width="70%" alt="Desktop preview in light mode"></a>
  <a href="images/mobile.png"><img src="images/mobile.png" width="25.3%" alt="Mobile preview in dark mode"></a>
</p>

## Appearance

Set `theme = "qinglan"` at the top of `config.toml`, then customize `[params.appearance]`.

<div align="center">

| Setting | Default | Options |
| :---: | :---: | :---: |
| `theme` | `auto` | `light` · `dark` |
| `accent` | `slate` | `jade` · `iris` |
| `landscape` | `true` | `false` |

</div>

- **Theme** follows the device in `auto` mode. A visitor’s saved choice takes priority.
- **Accent** changes links and controls. Publication cards keep their own palette.
- **Landscape** controls the illustration. Turn it off to keep just the weather tint, rain, and snow.

## Sections

Set `order` under `[params.home]` to move selected sections to the top. For example, `order = ["publications"]` puts papers first and keeps the other sections in their existing order.

Set individual switches to `false` under `[params.features]`. All are on by default.

<div align="center">

| Area | Switches |
| :---: | :---: |
| Homepage | `education` · `publications` · `awards` · `services` |
| Navigation | `blog` · `moments` · `photoWall` |

</div>

Empty homepage sections disappear automatically. Navigation switches hide links, but published URLs remain accessible. Turning off `moments` also removes its covers from the photo wall.

<details>
<summary><strong>Content and photos</strong></summary>

- **Profile** uses `profile` in `content/_index.md`. Portraits and paper thumbnails are optional.
- **Writing** uses `content/blogs/` and `content/moments/`. Set `cascade.contentLanguage` to `zh-CN` or `en` in each section’s `_index.md`.
- **Photo wall** combines photo bundles with Moment covers. Use `wall_photos` to select images or `wall_photos: []` to exclude a Moment. Ungrouped photos are placed automatically.

</details>

<details>
<summary><strong>Weather and landscapes</strong></summary>

Configure a weather API before enabling `[params.weather]`. Qinglan uses the configured city and never requests a visitor’s location.

The homepage, journal indexes, and 404 page support landscapes. The photo wall uses only a subtle tint.

</details>

<details>
<summary><strong>Theme files and overrides</strong></summary>

<div align="center">

| Directory | Purpose |
| :---: | :---: |
| [layouts](layouts/) | Templates and shortcodes |
| [assets/css/core](assets/css/core/) | Colors, type, and spacing |
| [assets/css/pages](assets/css/pages/) | Page layouts |
| [assets/js](assets/js/) | Reading, gallery, and weather |
| [data/qinglan](data/qinglan/) | Labels and landmarks |

</div>

Check [VERSION](VERSION) before upgrading. Back up the project and replace the theme directory as a unit. Keep content, configuration, and overrides at the project root.

To override a theme file, copy it to the same path under your project root. Add metadata in `layouts/partials/site/extra-head.html` or homepage resources in `layouts/partials/site/home-extra.html`.

</details>

---

<p align="center">
  <a href="LICENSE">MIT License</a> · <a href="THIRD_PARTY_NOTICES.md">Notices</a> · <a href="static/fonts/">Fonts</a>
</p>
