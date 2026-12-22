# Site architecture

The personal site uses Hugo Extended and the Qinglan theme. Keep reusable layouts,
styles and scripts in [themes/qinglan](../themes/qinglan/). The root
[layouts](../layouts/) and [assets](../assets/) add personal features.
The [starter](../starter/) ships from an explicit [export list](../scripts/template/export_template.py).
It can build without the personal data, API keys or 3D tools.

## Adding photographs

| Goal | Edit |
| --- | --- |
| Add to Index only | Drop public JPEG, PNG or WebP images into `content/photos/YYYY/album/`. No Markdown required. |
| Publish a story | Add a bundle in `content/moments/`. The cover and local photos rendered in the post join Index automatically. |
| Limit a story's photos | Set `wall_photos` on the Moment to an explicit list, or `[]` to opt out. Use `gallery.exclude` for individual automatic imports. |
| Generate Selected spreads | Set `gallery: {featured: true, location: Beijing}` on the Moment. Large sets split into groups of up to six. |
| Curate Selected | Edit [series.yaml](../data/gallery/series.yaml). Each print uses its exact path relative to `content/`, including the extension. |
| Include extra Moment images in the shared wall and camera | Edit [selections.yaml](../data/gallery/selections.yaml) for a Moment that already has a cover or a nonempty selection. |
| Adjust thumbnail composition or optical metadata | Use [overrides.yaml](../data/gallery/overrides.yaml). Keep sensitive metadata out of the public site. |
| Reorder the camera rolls | Edit [film.yaml](../data/xiaoman/film.yaml). The two orientations use distinct group orders. Keep the camera's named frame basenames unique. |

[Gallery templates](../themes/qinglan/layouts/partials/gallery/) collect, filter,
deduplicate by file content and resolve metadata before selecting spreads.
Manual spreads come first. Only unassigned photos enter automatic spreads.
The viewer and Index reuse the same links. A path in the data file is an
internal lookup key. Keep published filenames and bundle names stable so that
existing fragment links keep working. Legacy short keys work when unambiguous.

The shared [wall collector](../themes/qinglan/layouts/partials/media/wall-photos.html)
feeds both the gallery and the [Nest catalog](../layouts/partials/xiaoman/catalog.html).
Loose gallery imports and the automatic scan of rendered Moment images belong
to the gallery alone. The standalone theme still accepts `series`, `exposure`,
`exhibit` and `additional_photos` in the photos section front matter.

## Runtime and authoring

| Area | Entry and responsibilities |
| --- | --- |
| Site features | [City Spots](../assets/city-spots/city-spots.js) initializes map services. Cities, places, directions, views, events and poster export share one state module. |
| Page styles | The [stylesheet partial](../themes/qinglan/layouts/partials/stylesheet.html) assembles numbered gallery, article and City Spots styles in cascade order. Preserve the bundle target and order when adding rules. |
| Companion | [Runtime](../assets/xiaoman/runtime/) owns site behavior. [Model](../scripts/xiaoman/model/) and [renderer](../scripts/xiaoman/renderer/) produce the optional 3D assets. The home page defaults to SVG. |
| Nest | [Hugo entry](../layouts/partials/xiaoman/nest.html) resolves fingerprinted resources. [World](../scripts/xiaoman/nest/world.js) connects the scene and animation. Keep the public `/nest/` route, `/nest/cascade/` redirect and runtime asset paths stable. |
| Camera | [Rangefinder](../assets/xiaoman/nest/rangefinder/) owns camera controls and display. In `capture/`, `index.js` manages the session, `negative.js` integrates exposure, `writes.js` queues saves and `playback.js` decodes the current album selection. |

In [scripts/xiaoman/nest](../scripts/xiaoman/nest/), `core` loads resources and
supplies scene primitives. `architecture` builds the bridge and house.
`interior` assembles the room and desk. `landscape` builds terrain, water and
vegetation. `lighting` computes sun and weather. `materials` owns finishes and
aging. `companion` drives Xiaoman. `interaction` handles the camera path,
navigation and object actions.

The [generated asset manifest](../scripts/xiaoman/assets.json) lists inputs,
generators, outputs and Hugo consumers. Run `npm ci --prefix scripts/xiaoman`
once for asset authoring, then `make build-xiaoman` and
`make check-xiaoman-assets`. For room code alone, run
`node scripts/xiaoman/nest/build.mjs --code-only`. Keep the generated runtime
modules, models and baked textures with the corresponding source edits.
Ordinary Hugo builds consume those files directly.

## Verification and local work

- `make test` runs Python and Node unit tests. `make verify` builds and checks
  links, historical media, pages and the asset manifest. `make audit-assets`
  runs the manifest and media checks independently. Missing outputs fail.
  Duplicate images, source photos over 8 MiB and possible unused textures
  are review notes. Check dynamic references before removing anything.
- `make verify-template` exports and tests the standalone starter, including
  a subdirectory installation and same-name photos in different albums.
- `make studio PORT=1483` runs the local preview. In a second shell, run
  `make test-nest PORT=1483` and `make compare-xiaoman PORT=1483` with Playwright.
  See [browser checks](../CONTRIBUTING.md#before-submitting)
  for the offline UI and performance setup. Keep WebGL checks local.
- Save comparisons, screenshots, raw experiments and logs under `.audit/`.
  Keep Hugo output, dependency caches and release archives out of Git.
  Inspect `git status --short --untracked-files=all` before using the publication script.
