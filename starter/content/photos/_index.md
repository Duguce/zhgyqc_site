---
title: Photo Wall
outputs: [HTML]
# Individual bundles supply images to the wall without publishing empty pages.
cascade:
  _target:
    kind: page
  _build:
    list: local
    render: never
    publishResources: false
---
