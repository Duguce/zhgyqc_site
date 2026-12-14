<h1 align="center">Qingchen Yu</h1>

<p align="center">
  <a href="https://zhgyqc.site/">
    <img src="https://img.shields.io/badge/%F0%9F%8C%90_Website-zhgyqc.site-2563eb?style=for-the-badge&amp;labelColor=1e3a5f" alt="Website">
  </a>
  <a href="https://gohugo.io/">
    <img src="https://img.shields.io/badge/Built_with-Hugo-FF4088?style=for-the-badge&amp;logo=hugo&amp;logoColor=white" alt="Built with Hugo">
  </a>
  <br>
  <a href="https://github.com/Duguce/zhgyqc_site/blob/master/LICENSE">
    <img src="https://img.shields.io/badge/License-CC_BY--SA_4.0-059669?style=for-the-badge&amp;logo=creativecommons&amp;logoColor=white" alt="License">
  </a>
  <a href="https://vercel.com/">
    <img src="https://img.shields.io/badge/Deployed_on-Vercel-000000?style=for-the-badge&amp;logo=vercel&amp;logoColor=white" alt="Deployed on Vercel">
  </a>
  <a href="https://github.com/Duguce/zhgyqc_site">
    <img src="https://img.shields.io/badge/Source-GitHub-181717?style=for-the-badge&amp;logo=github&amp;logoColor=white" alt="Source Code">
  </a>
</p>

<p align="center"><em>Personal academic website · Research, writing, and moments.</em></p>

## Development

Requires **Hugo Extended 0.128.0**, Git, Make, and Python 3. No npm dependencies.

```sh
git clone https://github.com/Duguce/zhgyqc_site.git
cd zhgyqc_site
make serve
```

<table align="center">
  <thead><tr><th align="center" width="240">Command</th><th align="center">Purpose</th></tr></thead>
  <tbody>
    <tr><td align="center" nowrap><code>make check</code></td><td align="center">Check the pinned Hugo version</td></tr>
    <tr><td align="center" nowrap><code>make serve</code></td><td align="center">Live preview at localhost:1313</td></tr>
    <tr><td align="center" nowrap><code>make build</code></td><td align="center">Production output in <code>public/</code></td></tr>
    <tr><td align="center" nowrap><code>make verify</code></td><td align="center">Build and validate the site</td></tr>
    <tr><td align="center" nowrap><code>make test</code></td><td align="center">Run Python and Node.js unit tests</td></tr>
    <tr><td align="center" nowrap><code>make preview</code></td><td align="center">Build unpublished content</td></tr>
    <tr><td align="center" nowrap><code>make clean</code></td><td align="center">Clear generated output</td></tr>
    <tr><td align="center" nowrap><code>sh ./update.sh</code></td><td align="center">Commit and push to <code>master</code></td></tr>
  </tbody>
</table>

Preview includes unpublished content; use `make serve DRAFTS=false` for published posts only. Override the Hugo binary with `HUGO=/path/to/hugo`.

## Site structure

- `layouts/_default/baseof.html` provides the shared frame. The partials in `layouts/partials/site/` handle the head, navigation, theme, weather, and footer. The photo wall omits the header and footer to use the whole viewport.
- `layouts/partials/site/styles.html` bundles shared styles into one fingerprinted file. Load page-specific CSS in `site/head.html` and keep page scripts next to their template calls.
- `layouts/partials/article/` contains the list, card, pagination, and reading templates shared by Blog and Moments. Set `summary` in an article's front matter if the first paragraph is a table or code block.
- `layouts/_default/terms.html` lists tags and categories. `layouts/_default/list.html` groups entries within each one by year.
- `layouts/features/city-spots.html` is a standalone map. Hugo bundles its controller, service loaders, and route calculations from `assets/js/city-spots.js` and `assets/js/city-spots/`. Keep local map settings in the ignored `static/config/config.local.js`.

## Content

<table align="center">
  <thead><tr><th align="center">Edit</th><th align="center">Source</th></tr></thead>
  <tbody>
    <tr><td align="center">Profile and introduction</td><td align="center"><code>content/_index.md</code></td></tr>
    <tr><td align="center">Publications and author marks</td><td align="center"><code>data/publications.yaml</code></td></tr>
    <tr><td align="center">Education, awards, and service</td><td align="center"><code>data/home.yaml</code></td></tr>
    <tr><td align="center">Chinese articles</td><td align="center"><code>content/blogs/</code></td></tr>
    <tr><td align="center">English photo journals</td><td align="center"><code>content/moments/</code></td></tr>
    <tr><td align="center">Design tokens and page styles</td><td align="center"><code>assets/css/</code></td></tr>
    <tr><td align="center">Site templates and shortcodes</td><td align="center"><code>layouts/</code></td></tr>
  </tbody>
</table>

Use lowercase, date-prefixed names for new blog posts and Moments. The filename or bundle directory determines the public URL. Keep it stable after publication. A text-only blog post can be a single Markdown file. Keep article-specific media next to its article in a bundle.

Feature pages live in `content/features/`, the statistics page in `content/stats.md`, and the photo wall in `content/photos/`. A Moment can contribute its own images to the photo wall.

### Theme

- `assets/css/tokens.css` is the shared source for light and dark colors, widths, spacing, and fonts. New page styles should use `--site-*` semantic tokens instead of fixed light colors.
- The shared head loads `assets/css/theme.css` and `assets/js/theme.js`; the header uses `layouts/partials/site/theme-control.html`. Standalone templates should include `site/theme-bootstrap.html` before styles, then the shared theme stylesheet, script, and control.
- The initial theme follows the device setting. The icon button then switches directly between light and dark; a manual choice is saved in local storage.

### Fonts and browser caching

Hugo serves the WOFF2 files in `assets/fonts/` from the same origin. The weight stops and Unicode ranges live in `assets/css/webfonts.css`. Vercel gives fingerprinted CSS, JavaScript, fonts and Hugo-generated WebP variants a one-year browser cache. Keep mutable URLs such as HTML, weather and the statistics snapshot out of that rule.

`make verify` reports new Chinese characters that may need a font refresh. Until refreshed, the existing system font stack handles them. To refresh the checked-in subsets, save the pinned [Noto Sans SC](https://raw.githubusercontent.com/google/fonts/97b86ff6f36da243cc5de16185f9e82eebec2970/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf) and [Noto Serif SC](https://raw.githubusercontent.com/google/fonts/97b86ff6f36da243cc5de16185f9e82eebec2970/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf) as `.audit/fonts/NotoSansSC.ttf` and `.audit/fonts/NotoSerifSC.ttf`. Run these commands in a Python virtual environment.

```sh
make build
python3 -m pip install 'fonttools[woff]==4.69.1' 'brotli==1.2.1'
python3 scripts/subset_fonts.py .audit/fonts
make verify
```

Normal builds work offline without FontTools. The refresh script verifies source hashes and keeps the original weight axes and layout features. Font credits and licenses are in [static/fonts](static/fonts/).

### Ambient weather

Set `city` and the two-letter `country` in `[params.weather]` in `config.toml`, then redeploy. The default is Beijing, CN. Set `enabled = false` to disable weather site-wide. The public repository contains the configured city, so use a city name only.

The Vercel function at `/api/weather` looks up the configured city with [Open-Meteo](https://open-meteo.com/) and converts current conditions into visual effects. Both hosts share this endpoint. The browser and CDN cache the result for `refreshMinutes` (default 15). Changing the configuration changes the cache key. The site never requests visitor location. Data attribution is available in the footer ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

The weather code selects the scene. The same request supplies the air temperature in °C, which adjusts the light, rain and snow colors, snow depth and melt rate. The site keeps the visitor's light or dark theme. Reduced motion keeps the tint and disables moving effects.

For live local data, run `python3.11 api/weather.py` (Python 3.11 or newer) alongside `make serve`. The local API listens on 127.0.0.1:1314. The normal theme remains available offline. Hugo server previews also accept `?weather=clear`, `clouds`, `overcast`, `fog`, `rain` or `snow` on weather-enabled pages, even without the API. Add `&temp=-8` or `&temp=2` to compare cold and wet snow. Production builds ignore these overrides.

<details>
<summary>New Moments &amp; media</summary>

```sh
hugo new content --kind moments moments/2026-08-23-my-note
```

Edit the generated `index.md`, add images to its bundle, and set:

```yaml
cover: images/cover.jpg
cover_alt: A description of the scene
draft: false
```

```text
{{< photo src="images/cover.jpg" alt="A description" caption="A short caption" width="80" >}}
```

- Photos generate responsive WebP automatically. Keep published URLs stable.
- Shared images: `assets/images/` · Downloads: `static/files/` · Videos: `static/media/video/`.
- Legacy media mappings: `data/legacy_media.json`.
- Optional front matter: `math: true` or `vega: true`. Code highlighting runs at build time.

</details>

<details>
<summary>Photo wall</summary>

- Published Moments contribute their cover by default. Set `wall_photos` to choose the full selection from a Moment, or `wall_photos: []` to skip it.
- For a standalone photo, run `hugo new content --kind photo photos/my-photo`, add `photo.jpg`, and fill in `date`, `image`, and `alt` in `index.md`. Set `draft: false` when ready.
- A positive `rank` pins a photo ahead of the date order. Optional `focus` sets the crop position. The next site build updates the wall.

```yaml
wall_photos:
  - src: images/cover.jpg
    alt: The White Dagoba reflected in the lake
    focus: "50% 60%"
```

</details>

## Deployment

Publish from `master`, with an optional commit message:

```sh
sh ./update.sh "docs: update site"
```

- **GitHub Pages** — Actions verifies both URL layouts; `.hugo-version` pins Hugo.
- **Vercel** — `make build` → `public/`; set `HUGO_VERSION=0.128.0`, `HUGO_EXTENDED=true`, and Node.js **24.x**.
- **URLs** — `config.toml` sets the canonical domain. Keep `relativeURLs` and `canonifyURLs` disabled.

<details>
<summary>Verification</summary>

```sh
make verify BUILD_DIR=.audit/root
make verify BASE_URL=https://duguce.github.io/zhgyqc_site/ BUILD_DIR=.audit/pages
make test
```

`make verify` checks local links, anchors, duplicate IDs, media, sitemap, page structure, language and pagination. Builds clear `BUILD_DIR`, so use a dedicated output folder.

`make test` uses Python and Node.js 18+ with no npm dependencies. The local weather endpoint requires Python 3.11+ for `tomllib`. A local build without a statistics snapshot displays the unavailable state at `/stats/`.

</details>

<details>
<summary>Visitor statistics</summary>

- **Page:** `/stats/`, accessible directly; no site-wide entry.
- **Collection:** GoatCounter on the production homepage, blogs, and Moments.
- **Setup:** `[params.analytics]` in `config.toml`; site-only, read-only token in the Actions secret `GOATCOUNTER_API_KEY`.
- **Refresh:** every six hours via Actions → Pages JSON → Vercel rewrite; no data commits.
- **Data:** per-page sessions, Beijing time, completed hours only; referrers reduced to domains. Missing data is never shown as zero.
- **Scheduling:** GitHub may pause scheduled runs after 60 days of repository inactivity.

Browser opt-out:

```js
localStorage.setItem('site-analytics-opt-out', 'true')
```

</details>

## License

Original work: [CC BY-SA 4.0](LICENSE). The bundled [hugo-ht](https://github.com/hongtaoh/hugo-ht) theme and derived files retain their [MIT license and attribution](themes/hugo-ht/LICENSE.md).
