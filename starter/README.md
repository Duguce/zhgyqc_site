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

The photo wall uses each Moment’s cover by default. Set `wall_photos` to choose images or `wall_photos: []` to skip that Moment.

</details>

## Publish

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

---

<p align="center">
  Starter, theme, and examples · <a href="https://opensource.org/license/mit">MIT License</a><br>
  Keep the bundled notices and font licenses. Choose a license for your own content.
</p>
