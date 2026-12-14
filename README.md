<p align="center">
  <img src="themes/hugo-ht/static/media/logo.svg" alt="" width="48" height="48">
</p>

<h1 align="center">Qingchen Yu</h1>

<p align="center">Academic homepage, Chinese blog, and photo journal built with Hugo.</p>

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

<p align="center">
  <a href="https://zhgyqc.site/">zhgyqc.site</a> ·
  <a href="https://zhgyqc.site/moments/">Moments</a> ·
  <a href="https://zhgyqc.site/blogs/">Blog</a> ·
  <a href="https://zhgyqc.site/photos/">Photo wall</a>
</p>

## Quick start

Install [Hugo Extended 0.128.0](https://github.com/gohugoio/hugo/releases/tag/v0.128.0), Git, and Make.

```sh
git clone https://github.com/Duguce/zhgyqc_site.git
cd zhgyqc_site
make serve
```

Open [localhost:1313](http://localhost:1313/). To preview published content only, run `make serve DRAFTS=false`.

## Where to edit

| Area | Source |
| :---: | :---: |
| Homepage | [Bio](content/_index.md) · [CV](data/home.yaml) · [Publications](data/publications.yaml) |
| Writing | [Blog](content/blogs/) · [Moments](content/moments/) |
| Photo wall | [Photos](content/photos/) · [Layout](content/photos/_index.md) |
| Theme | [Tokens](assets/css/tokens.css) · [Fonts](assets/css/webfonts.css) · [Templates](layouts/) |
| Weather | [City settings](config.toml) |

## Build and verify

```sh
make build    # Generate public/
make verify   # Build and check
make test     # Run unit tests
```

Verification requires Python 3. Tests also use Node.js 18+. No npm install is needed.

---

© Qingchen Yu · [CC BY-SA 4.0](LICENSE) · [hugo-ht and derivatives (MIT)](themes/hugo-ht/LICENSE.md) · [Font licenses](static/fonts/)
