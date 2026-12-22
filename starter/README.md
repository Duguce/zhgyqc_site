<h1 align="center">Qinglan</h1>

<p align="center">A starter site with a research profile, a bilingual journal, and a photo wall.</p>

<p align="center">
  <a href="https://github.com/gohugoio/hugo/releases/tag/v0.128.0"><img src="https://img.shields.io/badge/Hugo_Extended-0.128.0-c34877?style=flat&amp;labelColor=364b60&amp;logo=hugo&amp;logoColor=white" alt="Hugo Extended 0.128.0"></a>
  <a href=".github/workflows/pages.yml"><img src="https://img.shields.io/badge/GitHub-Pages-377bad?style=flat&amp;labelColor=364b60&amp;logo=github&amp;logoColor=white" alt="GitHub Pages workflow"></a>
  <a href="vercel.json"><img src="https://img.shields.io/badge/Vercel-Ready-202731?style=flat&amp;labelColor=364b60&amp;logo=vercel&amp;logoColor=white" alt="Vercel configuration"></a>
  <a href="https://opensource.org/license/mit"><img src="https://img.shields.io/badge/License-MIT-287f74?style=flat&amp;labelColor=364b60" alt="MIT License"></a>
</p>

## Preview

Install [Hugo Extended 0.128.0](https://github.com/gohugoio/hugo/releases/tag/v0.128.0). Start the server in the folder created by `make init` or extracted from `qinglan.zip`.

```sh
hugo server
```

Open [localhost:1313](http://localhost:1313/). In the original repository, use `make demo` from the root.

## Personalize

Check `title` and `baseURL` in [config.toml](config.toml). Replace the fictional profile, publications, and artwork before publishing.

<div align="center">

| Content | Edit |
| :---: | :---: |
| Name, bio, and links | [Profile](content/_index.md) |
| Education, awards, and services | [Home records](data/home.yaml) |
| Papers and authors | [Publications](data/publications.yaml) |
| Posts and language | [Blog](content/blogs/) · [Moments](content/moments/) |
| Photo wall | [Photos](content/photos/) · [Sample Moment](content/moments/the-ridge/index.md) |

</div>

<details>
<summary><strong>Sections and appearance</strong></summary>

Use `[params.features]` to hide home sections and navigation links. To stop publishing a section, remove its directory from `content/`.

Set the initial theme, accent, and landscape in `[params.appearance]`. See `themes/qinglan/README.md` in the exported site for details. To override a template, copy it from `themes/qinglan/layouts/` to the matching path in `layouts/`.

</details>

<details>
<summary><strong>Portraits, paper thumbnails, and photos</strong></summary>

Replace [the sample images](assets/images/) in `assets/images/`. Set `profile.portrait` or a paper’s `image` to `images/filename.jpg`. Add `image_alt` for each paper thumbnail.

Published Moments contribute their cover and local photos used in the post. Set `wall_photos` to choose images or `wall_photos: []` to skip that Moment. Add `gallery: {featured: true}` to create a Selected spread. You can also drop photographs in `content/photos/2026/album-name/` without a Markdown file.

</details>

<details>
<summary><strong>Menu and homepage order</strong></summary>

In `config.toml`, change each `[[menu.main]]` item's `name` and `weight`. Lower weights come first. Keep its `identifier` and local URL aligned with the section.

Under `[params.home]`, set `order = ["publications", "education"]` to put papers first. Remaining sections follow in their default order. Use `[params.features]` to hide them.

In `data/publications.yaml`, mark the site owner with `self: true`. Use `equal: true` or `corresponding: true` on individual authors and enable `params.showAuthorNote` for the legend.

</details>

## Verify and publish

Run `make doctor` with Make and Python 3.9+, or `python3 scripts/doctor.py` without Make. It checks the pinned Hugo release, configuration, theme files, local links and images in a temporary build. It leaves `public/` intact and does not test live services.

Run `hugo --minify` to build `public/` locally.

- **GitHub Pages** — Select **GitHub Actions** as the Pages source. Run [Publish Qinglan to GitHub Pages](.github/workflows/pages.yml) from Actions. The workflow sets the project URL.
- **Vercel** — Select Hugo and set `HUGO_VERSION` to the version in `.hugo-version`.

<details>
<summary><strong>Optional weather setup</strong></summary>

Weather, analytics, and comments are off by default. To enable weather, set `enabled = true`, `city`, and `country` under `[params.weather]`. A blank country uses the first matching city. Specify the two-letter country code for ambiguous names.

- **Local preview** — Run `python3.11 api/weather.py` alongside Hugo.
- **Vercel** — The starter includes the weather API.
- **Static hosts** — Supply an HTTPS `endpoint` and set the API’s `allowedOrigin` to your site origin.

Weather data comes from [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

</details>

<details>
<summary><strong>Optional comments and analytics</strong></summary>

For Giscus, set `repo`, `repoId`, `category` and `categoryId` under `[params.giscus]` before enabling it. For GoatCounter, set `site` to the HTTPS account URL and `hostname` to your production hostname under `[params.analytics]`. Keep private tokens out of site configuration.

</details>

## Upgrade

1. Check `themes/qinglan/VERSION` and read the target release notes. Back up the project or commit your work, including any local overrides.
2. Extract the new ZIP **outside your project**. Compare `.hugo-version` and move custom theme edits into matching project paths such as `layouts/` or `assets/`.
3. Move your old `themes/qinglan/` to the backup and copy in the new theme folder. Keep your own `config.toml`, `content/`, `data/`, `assets/` and `layouts/`.
4. Review changes to `api/weather.py`, `scripts/`, `Makefile` and deployment settings separately. Run `make doctor` and preview with `hugo server` before publishing.

To roll back, restore the previous theme and any other files changed during the upgrade, then run the checks again.

---

<p align="center">
  Starter, theme, and examples · <a href="https://opensource.org/license/mit">MIT License</a><br>
  Keep the bundled notices and font licenses. Choose a license for your own content.
</p>
