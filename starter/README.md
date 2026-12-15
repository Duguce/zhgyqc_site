# Qinglan · 晴岚

A Hugo starter for a research profile, a bilingual journal, and a photo wall.

## Get started

Install Hugo Extended at the version in `.hugo-version`. Run `hugo server`
from the extracted folder and open [localhost:1313](http://localhost:1313/).
Set `baseURL` and `title` in [config.toml](config.toml) before publishing.

| To change | Edit |
| --- | --- |
| Name, bio, and links | [content/_index.md](content/_index.md) |
| Education, awards, and services | [data/home.yaml](data/home.yaml) |
| Papers and authors | [data/publications.yaml](data/publications.yaml) |
| Posts and language | [content/blogs/](content/blogs/) and [content/moments/](content/moments/) |
| Gallery | [Moment images](content/moments/the-ridge/index.md) or a bundle in [content/photos/](content/photos/) |

Use `[params.features]` to hide home sections and navigation links. To stop
publishing a section, remove its directory from `content/`. Set the default
theme, accent, and landscape in `[params.appearance]`. See `themes/qinglan/README.md`
in the exported site for all options.

Delete unused data files to hide their sections. For a portrait or a paper thumbnail,
put an image in `assets/images/` and set `profile.portrait` or the paper's `image`
to `images/filename.jpg`. Set `image_alt` for paper thumbnails.
A Moment contributes its cover to the wall unless you specify `wall_photos`.
Use an empty list to exclude it. To customize a layout, copy it from
`themes/qinglan/layouts/` to the matching path in `layouts/`.

## Publish

Run `hugo --minify` to build `public/`. For GitHub Pages, select **GitHub Actions**
as the Pages source and run **Publish Qinglan to GitHub Pages** from Actions.
The workflow sets the project URL automatically. For Vercel, select Hugo and
set `HUGO_VERSION` to the value in `.hugo-version`.

Weather, analytics, and comments start disabled. For weather on Vercel, set
`enabled = true`, `city`, and `country` under `[params.weather]`.
For local weather, run `python3.11 api/weather.py` alongside Hugo.
On static hosts, supply your own HTTPS `endpoint` and set the API's
`allowedOrigin` to your site origin. Weather data comes from
[Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## License

The starter, theme, and example content use the MIT License.
Keep the third-party notices and font licenses shipped with the theme.
Choose your own terms for the content you add.
