---
title: Photographs
outputs: [HTML]
_build:
  publishResources: false
# Selected works, in reading order. Unlisted prints still appear in Index.
show_exposure: true
# Hugo 0.128 cannot decode these two JPEG headers. Only optical values,
# transcribed from the originals, are exposed in the viewer.
exposure:
  beihang-white-flowers: {focallength: 5.59, fnumber: 1.8, exposuretime: 0.009994827, isospeedratings: 160}
  beihang-pink-flowers: {focallength: 13.85, fnumber: 2.6, exposuretime: 0.009995011, isospeedratings: 1250}
series:
  - title: From Day to Dusk
    place: Beihai Park
    period: August 2026
    layout: time
    prints: [beihai-white-dagoba-night, beihai-white-dagoba-day]
  - title: Autumn Trails
    place: Fenghuangling
    period: October 2026
    layout: portrait
    prints: [fenghuangling-autumn-leaves, fenghuangling-white-dog, fenghuangling-heavenly-ladder]
  - title: Two Faces of the Moon
    place: Night sky
    period: June 2026
    layout: moon
    prints: [silver-moon, orange-moon]
  - title: Beneath the Eaves
    place: Temple of Heaven
    period: Beijing, 2026
    layout: portrait
    prints: [temple-of-heaven-evening, hall-of-prayer, imperial-vault-of-heaven]
  - title: In Bloom
    place: Beihang University
    period: April 2026
    layout: diptych
    prints: [beihang-white-flowers, beihang-pink-flowers]
  - title: Beyond the Ridge
    place: The Great Wall
    period: Winter 2026
    layout: scroll
    prints: [great-wall-along-the-ridge, snow-dusted-mountain-ridge, snow-on-green-leaves]
  - title: Echoes of Chang’an
    place: Xi'an
    period: December 2025
    layout: diptych
    prints: [big-wild-goose-pagoda, xian-bell-tower-night]
  - title: After the Rain
    place: Rainbows
    period: November 2026
    layout: landscape
    prints: [shanghai-bund-rainbow, rainbow-in-fountain-mist]
# The camera in the Nest retains its independent film order.
exhibit:
  groups:
    lake: [beihai-white-dagoba-night, beihai-white-dagoba-day]
    ridge: [fenghuangling-heavenly-ladder, [fenghuangling-autumn-leaves, fenghuangling-white-dog]]
    stone: [fenghuangling-feilai-pagoda, fenghuangling-jade-rabbit-stone]
    moon: [silver-moon, orange-moon]
    temple: [temple-of-heaven-evening, hall-of-prayer]
    blossoms: [beihang-white-flowers, beihang-pink-flowers]
  landscape: [lake, stone, ridge, moon, blossoms, temple]
  portrait: [lake, ridge, stone, blossoms, moon, temple]
  focus: {fenghuangling-white-dog: "48% 65%", temple-of-heaven-evening: "52% 57%", imperial-vault-of-heaven: "50% 35%", big-wild-goose-pagoda: "50% 18%", xian-bell-tower-night: "50% 28%"}
  trim_bottom: {beihang-white-flowers: 0.09, beihang-pink-flowers: 0.09}
additional_photos:
  2026-10-24-fenghuangling-autumn-hike:
    - {src: images/fenghuangling-heavenly-ladder.jpg, alt: The Heavenly Ladder on Fenghuangling}
    - {src: images/fenghuangling-jade-rabbit-stone.jpg, alt: Jade Rabbit Stone on Fenghuangling}
  2026-06-01-capturing-the-moon:
    - {src: images/silver-moon.jpg, alt: Craters on the silver moon}
  2026-05-16-temple-of-heaven-weekend:
    - {src: images/imperial-vault-of-heaven.jpg, alt: The Imperial Vault of Heaven}
  2026-04-09-beihang-spring-flowers:
    - {src: images/beihang-pink-flowers.jpg, alt: Pink spring blossoms on Beihang campus}
cascade:
  _target:
    kind: page
  _build:
    list: local
    render: never
    publishResources: false
---
