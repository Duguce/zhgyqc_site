# Changelog

## 1.0.0

**Start with `qinglan.zip`** from the release assets. The automatic source archives include the maintainer’s personal site. Verify the ZIP against `qinglan.zip.sha256` before extracting it into a new folder.

### First site

1. Install Hugo Extended 0.128.0 and open the extracted folder.
2. Replace the example profile, papers, photos and `baseURL`. Run `make doctor` with Python 3.9+ and Make for a local check.
3. Run `hugo server` to preview or `hugo --minify` to build. The starter includes GitHub Pages and Vercel configuration.

### Highlights

- Arrange education, publications, awards and services independently of navigation. Missing records disappear automatically.
- Publish English or Chinese writing and combine journal covers with standalone photos.
- Choose light or dark mode, three accents, and optional seasonal artwork with city weather. Weather, comments and analytics start disabled.
- Use keyboard navigation, reduced motion and responsive images on desktop and mobile.

### Upgrading from an earlier checkout

Back up your project and move any theme edits to project overrides. Replace only `themes/qinglan/`. Compare the starter’s configuration, optional weather API and diagnostic tools separately. See the starter README for rollback instructions.
