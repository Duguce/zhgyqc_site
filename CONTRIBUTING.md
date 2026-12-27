<h1 align="center">Contributing to Qinglan</h1>

<p align="center">
  <a href="themes/qinglan/README.md">Theme guide</a> ·
  <a href="starter/README.md">Starter guide</a> ·
  <a href="https://github.com/Duguce/zhgyqc_site/issues/new/choose">Open an issue</a>
</p>

## Preview locally

Install [Hugo Extended 0.128.0](https://github.com/gohugoio/hugo/releases/tag/v0.128.0), Git and Make.
Run one command from the repository root, then open the matching preview.

<div align="center">

| Preview | Command |
| :---: | :---: |
| [Qinglan starter](http://localhost:1313/) | `make demo` |
| [Personal site](http://localhost:1313/) | `make serve` |
| [Studio](http://127.0.0.1:1313/xiaoman-studio/) · [Nest](http://127.0.0.1:1313/nest/) | `make studio` |

</div>

**Reporting a theme bug?** Reproduce it in the starter with sample data.
Leave personal details, analytics IDs and API keys out of reports and screenshots.

## Before submitting

Use Python 3.9+ and Node.js 22+.

<div align="center">

| Check | Command |
| :---: | :---: |
| Unit tests | `make test` |
| Site & links | `make verify` |
| Starter | `make verify-template` |

</div>

- **Pull request** — Explain what changed, why and which checks you ran or skipped.
- **UI changes** — Include desktop and mobile screenshots in both themes. Test keyboard navigation, reduced motion, long text and empty states.

## Task guides

<details>
<summary><strong>Where to edit</strong></summary>

<div align="center">

| Area | Files |
| :---: | :---: |
| Shared theme | [Layouts](themes/qinglan/layouts/) · [Assets](themes/qinglan/assets/) |
| Starter | [Example site](starter/) · [Export list](scripts/template/export_template.py) |
| Personal site | [Layouts](layouts/) · [Assets](assets/) · [Content](content/) |
| Xiaoman | [Artwork](assets/xiaoman/) · [3D source](scripts/xiaoman/) |
| Tools & tests | [Scripts](scripts/) · [Tests](tests/) |

</div>

Keep personal content and Xiaoman out of the starter. When adding starter files, update the export list.
Group tests by feature and add `__init__.py` to new Python test directories.

</details>

<details>
<summary><strong>Article verification and subscriptions</strong></summary>

After testing a tutorial end to end, add `verified_on: "YYYY-MM-DD"` to its front matter.
Leave it out for edits and link checks. The verification date is independent of the last edit.

- `make verify` checks RSS dates, entries and legacy subscription addresses offline.
- `make check-content` checks links and images in published articles and papers. It also runs [weekly](.github/workflows/content.yml), independently of deployment.
- Review access restrictions and timeouts manually. Missing local files and confirmed HTTP 404 or 410 responses fail the link check.

</details>

<details>
<summary><strong>Browser and accessibility checks</strong></summary>

Install `playwright@1.62.1` and `axe-core@4.10.3` in a separate directory.
Set `NODE_PATH` to its `node_modules` and install Playwright’s Chromium and WebKit browsers.
After `make verify`, run the following locally.

```sh
UI_A11Y=1 \
  node tests/ui/check.mjs \
  public --ci
UI_BROWSER=webkit \
  node tests/ui/check.mjs \
  public --ci
```

Review visual differences before updating [reference images](tests/weather/landscape/).
Check the [homepage size limits](tests/ui/profile.mjs) before adding assets.

</details>

<details>
<summary><strong>Xiaoman and the 3D Nest</strong></summary>

Run `make studio` to [compare 2D and 3D](http://127.0.0.1:1313/xiaoman-compare/).
Press **H** in the Nest for controls.

The preview uses prebuilt assets. If you edit the [3D source](scripts/xiaoman/), run these commands and restart the preview.

```sh
npm ci --prefix scripts/xiaoman
make build-xiaoman
make check-xiaoman-assets
```

Keep [asset dependencies](scripts/xiaoman/assets.json) ahead of the files that use them.
Commit generated assets with their sources. Keep screenshots in `.audit/` and original artwork in `.local-assets/`.

With Playwright installed, keep Studio running and use a second terminal.

- `make compare-xiaoman` checks motion, loading and fallback.
- `make test-nest` checks the room, camera and mobile layout with WebGL 2.

</details>

<details>
<summary><strong>Releases · Maintainers only</strong></summary>

Match [VERSION](themes/qinglan/VERSION) to the latest [changelog](CHANGELOG.md) heading.
Run `make release-check` before tagging and `make check-publish` to review files before pushing.

</details>

---

<p align="center">
  <a href="themes/qinglan/LICENSE">Theme · MIT</a> &nbsp;·&nbsp;
  <a href="LICENSE">Content · CC BY-SA 4.0</a> &nbsp;·&nbsp;
  <a href="themes/qinglan/THIRD_PARTY_NOTICES.md">Notices</a>
</p>
