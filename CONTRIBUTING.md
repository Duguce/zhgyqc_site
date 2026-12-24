# Contributing to Qinglan

Use the [starter](starter/) to reproduce issues with the theme. Keep personal
content, analytics identifiers, and private API keys out of examples and bug reports.

## Local setup

Use Hugo Extended from [.hugo-version](.hugo-version), Make, Python 3.9+, and
Node.js 22+. The optional local weather API needs Python 3.11+.

```sh
make demo             # Standalone example at http://localhost:1313/
make serve            # Personal site on the same port, run separately
```

Edit shared layouts and assets in [themes/qinglan](themes/qinglan/).
Keep site-specific overrides under the root `layouts/` and `assets/`.
Keep city map and analytics assets in [city-spots](assets/city-spots/) and
[stats](assets/stats/). The shared feature styles stay in [assets/css](assets/css/).

## Repository tools

Run `make audit-assets` for a fast local check of the
[asset manifest](scripts/xiaoman/assets.json).

Run `make check-publish` to preview changed paths and check generated art
before publishing. The same preflight runs in `update.sh`. For a deliberate
large addition or partial release, review and stage the intended files, then
use `sh update.sh --staged "message"`. Local archives, caches and process
files remain excluded. Keep source changes and their generated assets together.

Store optional local tools in `.cache/tools/hugo` and `.cache/tools/browsers/`.
Keep original local artwork in `.local-assets/`. Use `make clean-audit` to
list possible old captures and reports under `.audit/`. It skips the three
most recent runs and never removes files.

Run Make targets from the repository root. Keep build tools in `scripts/` and
group tests by feature in `tests/`. Use snake_case for Python files and
kebab-case for JavaScript and shell scripts.

| Directory | Responsibility |
| --- | --- |
| [scripts/site](scripts/site/) | Hugo version, site diagnostics, built pages and fonts |
| [scripts/stats](scripts/stats/) | Collect and verify public statistics snapshots |
| [scripts/template](scripts/template/) | Export, validate and release Qinglan |
| [scripts/xiaoman](scripts/xiaoman/) | Build character, camera and workstation assets |
| [tests/ui](tests/ui/) · [tests/shared](tests/shared/) | Site visuals and shared image comparison |
| [tests/xiaoman](tests/xiaoman/) | Unit, browser and 3D model tests |

Add `__init__.py` to new Python test directories for discovery. Update the
[export list](scripts/template/export_template.py) when adding starter files.
Only `doctor.py` and `site_checks.py` from `scripts/site/` ship under the
starter’s `scripts/` directory.

## Xiaoman

[Xiaoman](assets/xiaoman/) belongs to the personal site and stays outside
the Qinglan starter. Run `make studio` to preview the [Studio](http://127.0.0.1:1313/xiaoman-studio/),
[2D and 3D side by side](http://127.0.0.1:1313/xiaoman-compare/) or the
[3D Nest](http://127.0.0.1:1313/nest/). Use `PORT=1413` if needed.

The [2D artwork](assets/xiaoman/art/xiaoman.svg) supplies the fallback and the
3D palette. Hugo uses prebuilt assets. To edit the [3D sources](scripts/xiaoman/) with Node.js 22+,
run `npm ci --prefix scripts/xiaoman` once, then `make build-xiaoman` and
`make check-xiaoman-assets`. Keep the files in `assets/models/xiaoman/`
and the generated camera, lantern and texture files in sync with their
sources. Keep local studies, captures and build copies under `.audit/`.

[Authoring](scripts/xiaoman/authoring/) holds the offline camera,
lantern and texture sources. [Build tools](scripts/xiaoman/build/) pack GLBs
and bundle the browser code. The shared character model and motion math live
in `model/` and `renderer/`. Keep Three.js pinned and review the viewer-only
shader and serialization transforms when upgrading.

The ordered [asset manifest](scripts/xiaoman/assets.json) feeds the Hugo
template, renderer build and budget check. List dependencies before consumers.
Use `scene` for models and textures required before entry, `entry` for modules
loaded during startup and `interaction` for the on-demand projector browser.
Rebuild and restart the preview after changing this list. The art build checks
linear texture pixels and compares all three GLBs (companion, camera and
lanterns) with Three.js. The [reader](scripts/xiaoman/nest/core/model.js)
supports packed indexed triangles and zero-based sparse float morph targets.

`make verify` includes the CPU-only `make check-budget` against the production
build. Local WebGL regression tests additionally cover lighting, movement,
context restoration and photography. CI does not launch a browser.

Use `make test-xiaoman` for unit tests. With Playwright set up as described
below, `make verify-xiaoman` runs browser checks on a temporary server.
Run `make compare-xiaoman` against a running Studio server to test model
motion, first appearance and fallback. This also needs the 3D dependencies.

The personal site includes [Xiaoman’s Nest](http://127.0.0.1:1313/nest/) when
the companion is enabled. Choose **Nest** on Xiaoman’s wheel or press
**Alt + Shift + N** on any site page. Press **H** for controls. Escape from the room returns to the previous
page and scroll position. Direct visits return home. Only the local Hugo
server includes Studio and accepts weather previews.

The [site script](assets/xiaoman/site/nest.js) saves the last blog bookmark,
one Moment and two photo IDs locally. Open the book to resume reading, the
letter to revisit a Moment or a print to view its photo. The room uses the
first two gallery photos until you open others. Choose **Rest on the rug** to let Xiaoman sleep. Tap Xiaoman to wake up.

Give each paper a unique, stable `id` in [publications.yaml](data/publications.yaml)
to include it on the tablet. Select a title to jump to the homepage card,
or a bookmark to save it on this device. The tablet remembers the last
paper opened from either page. Escape closes the list first.

**Visit Nest** uses the configured city's weather and the site's saved theme.
Run `python3.11 api/weather.py` alongside Hugo for live local observations.
The desk lamp remembers your choice locally. The first visit in a tab
plays the full approach unless the visitor prefers reduced motion. The old
`/nest/cascade/` address forwards the query and fragment to `/nest/`.
Visitors without WebGL 2 can still follow the site links.

Try [spring dawn](http://127.0.0.1:1313/nest/?weather=clear&period=dawn&season=spring),
[summer rain](http://127.0.0.1:1313/nest/?weather=rain&temp=28&wind=-0.6&season=summer),
[autumn dusk](http://127.0.0.1:1313/nest/?weather=clear&period=dusk&season=autumn)
or [winter snow](http://127.0.0.1:1313/nest/?weather=snow&temp=-9&period=night&season=winter).

The room estimates the current solar term using the site's civil date.
Local previews accept the pinyin names in the [calendar](scripts/xiaoman/nest/lighting/almanac.mjs).
Try [Xiaoman](http://127.0.0.1:1313/nest/?view=desk&weather=clear&period=day&season=spring&term=xiaoman)
and leave the pointer still for a few seconds. Use `replay=1` for the full approach.
Reading, the camera and pointer input take priority over idle routines.

The [scene](scripts/xiaoman/nest/) owns the camera path, weather and
lighting. It uses [room textures](assets/xiaoman/nest/cascade/) and the
[desk artwork](assets/xiaoman/nest/art/). Keep the cup crop in the asset
manifest aligned with the UV coordinates in `ceramics.js`. The [camera](assets/xiaoman/nest/rangefinder/)
reads the live scene for its viewfinder and saved photographs.

Run `make test-nest` against a running Studio server with WebGL 2 for
the full journey, desk, camera, prints and mobile checks. To test
loading interruptions and texture recovery, run `make compare-xiaoman`.

In Studio, filter clips by group or name and use **Add clip** to build a
loop. Pause to mark a pose, then select its diamond to return to that frame.
**Compare** synchronizes the two clocks while keeping separate environments.
**Joints** shows the rig in both views. Marks and queues last until reload.
The live panel measures Studio playback and resources. Use the production
build for visitor download sizes.

Register clip durations in `core/actions.mjs` and keep selection rules in
`core/`. Input recognition lives in `input/`, homepage integration in `site/`
and poses and props in `animation/`. Keep lazy loading in `runtime/` and
[the Hugo partials](layouts/partials/xiaoman/). The studio shares the
production renderer. Review changes to [reference frames](tests/xiaoman/frames/)
separately from code moves.

## Before submitting

```sh
make test
make verify
make verify-template
```

For UI work, include light and dark previews at desktop and mobile widths.
Check keyboard access, reduced motion, long text, and empty sections.
Keep original image detail and publication wrapping intact.

<details>
<summary><strong>Browser checks and performance</strong></summary>

The Pages build runs `make test` and `make verify` on master. The
[site checks workflow](.github/workflows/visual.yml) runs the same checks on
pull requests and verifies the starter before publishing a version tag.
Browser, WebGL, screenshot and size checks run locally.

Install `playwright@1.62.1` and `axe-core@4.10.3` in a disposable directory,
install the corresponding browsers and set `NODE_PATH` to its `node_modules`.
Run the following from the repository root after `make verify`.

```sh
UI_A11Y=1 UI_BROWSER=chromium node tests/ui/check.mjs public --ci
UI_BROWSER=webkit node tests/ui/check.mjs public --ci
```

To include the starter, follow the workflow’s build step and set `UI_STARTER`
to the resulting `public/` directory. Use the dark theme and jade accent.
Run `UI_BROWSER=firefox node tests/ui/check.mjs public --starter-only` to check the
standalone site at five viewport widths without comparing rasterized artwork.

The offline rain fixture measures a cold Chromium homepage at 1280 × 720 and
1× pixel density. It counts unique local resources. Time and frame-rate
measurements are diagnostic because machines vary.

| Resource | Limit |
| :---: | :---: |
| HTML, CSS, and JS combined, gzip | 32 KiB |
| WOFF2 fonts | 320 KiB |
| Images | 120 KiB |

Review a size increase before changing a limit. Inspect visual differences
before refreshing any screenshot references.

</details>

## Release rehearsal

Keep `themes/qinglan/VERSION` and the matching `## X.Y.Z` heading in `CHANGELOG.md` in sync.
Run `make release-check` before tagging. It rebuilds the site and starter, verifies the ZIP checksum and prints the release notes without pushing or creating tags.
For a local tag check, run `python3 scripts/template/release_notes.py --tag v1.0.0` with the intended version.

## Pull requests

Keep each change focused. Explain the problem, list checks run, and use
a short commit message such as `fix(gallery): restore focus after closing a photo`.
Leave version tags and releases to the maintainer.

The [theme license](themes/qinglan/LICENSE) covers the theme and examples.
The personal site's original content uses a [separate license](LICENSE).
Preserve [third-party notices](themes/qinglan/THIRD_PARTY_NOTICES.md).

### Companion regression checks

Run `make verify-xiaoman EXTRA_BROWSERS="webkit firefox"` with the corresponding
Playwright engines installed. Chromium checks Studio snapshots and the homepage.
All three browsers check the Nest entrance and navigation without WebGL.
Use `make check-xiaoman-assets` to check the compiled room and model data.
The Studio checks include asset sizes. Use `make test-nest`
locally with WebGL 2 for the 3D desk, live viewfinder, shutter and photo storage. The Linux
headless Chromium references in `tests/xiaoman/frames/linux/` come from run
[49973434546](https://github.com/Duguce/zhgyqc_site/actions/runs/49973434546)
on the pre-refactor revision. The original Chrome references stay in the parent
directory. Both use the same pixel thresholds. Inspect failures before updating
either set.

The first summon loads the controller and rig in parallel. The calendar and
weather adapter can run in reduced motion. The animation clock, stage and
character share one request. Pointer tracking, the menu with snack art,
holiday artwork, scenes and discoveries load on demand. Test the combined
transfer size when moving code between these groups.
