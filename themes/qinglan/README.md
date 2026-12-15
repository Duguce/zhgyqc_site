# Qinglan · 晴岚

A Hugo theme for research profiles, essays, and photography. Requires Hugo Extended
0.128.0. Set `theme = "qinglan"` in your Hugo configuration.

## Structure

| Directory | Purpose |
| --- | --- |
| [layouts](layouts/) | Page types, shared partials, and shortcodes |
| [assets/css/core](assets/css/core/) | Color tokens, typography, and the site shell |
| [assets/css/pages](assets/css/pages/) | Page layouts and responsive rules |
| [assets/js](assets/js/) | Theme switch, reading tools, gallery, and weather |
| [data/qinglan](data/qinglan/) | English and Chinese labels, landmark aliases |

## Settings

In `config.toml`, use `[params.features]` to show or hide `education`, `publications`,
`awards`, and `services`. The `blog`, `moments`, and `photoWall` switches control
navigation and related links. Turning off Moments also removes its covers from
the photo wall. Direct URLs remain public while the content is published.

| `[params.appearance]` | Options | Default |
| --- | --- | --- |
| `theme` | `auto` follows the device, `light` or `dark` sets the initial theme. A saved choice takes priority. | `auto` |
| `accent` | `slate`, `jade`, or `iris`. Publication cards keep their own palette. | `slate` |
| `landscape` | Set to `false` to hide illustrations while keeping weather tints and precipitation. | `true` |

## Customization

Keep personal content and settings in the Hugo project root. A project file at
the same relative path overrides its theme counterpart. For example, add
`layouts/partials/site/extra-head.html` for page-specific metadata or
`layouts/partials/site/home-extra.html` for extra home resources.

- **Profile** reads `profile` in `content/_index.md`. Portraits and paper
  thumbnails are optional. Empty education, publications, awards, and services
  sections are hidden.
- **Writing** uses the `blogs` and `moments` sections. Set `cascade.contentLanguage`
  to `zh-CN` or `en` in a section's `_index.md`.
- **Photos** combines standalone photo bundles and Moment covers. Use
  `wall_photos` for a custom selection. Unlisted photos are placed automatically.
- **Weather** uses `params.weather`. Enable it only after providing an API.
  The home page, journal indexes, and 404 support landscapes. The photo wall
  receives only an ambient tint. The site never asks for a visitor's position.

[MIT](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
