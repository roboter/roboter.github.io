---
title: 'TTGO T5 ePaper Display — Specs, Panel Variants & Firmware Guide'
description: 'Features, electrical specifications, panel size comparison (1.54" to 2.9"), and firmware repository for the LilyGO TTGO T5 ESP32 ePaper display.'
pubDate: '2024-03-23T00:00:00.000Z'
heroImage: '/images/20240323-TTGO-T5-ePaper/hero.png'
categories: ['esp32']
tags: ['TTGO', 'ePaper', 'ESP32', 'E-Ink', 'LilyGO']
---

The **LilyGO TTGO T5** combines an **ESP32** microcontroller with an **E-Ink (ePaper)** display on a single compact board. Unlike TFT or OLED modules, bistable ePaper retains the last rendered image even after power is removed, making it well-suited for battery-powered dashboards, weather stations, shelf labels, and sensor nodes that spend most of their time in deep sleep.

## Key Display Features

- **Zero-power image retention:** No backlight is required; the display keeps showing the last frame for a long time even when powered down.
- **Ultra-low power consumption:** Energy is primarily consumed only during screen refreshes (`26.4 mW` typical), while standby draw drops below `0.017 mW`.
- **Sunlight readability:** Reflective electrophoretic ink offers a wide viewing angle (`>170°`) without glare from a backlight.
- **Arduino-ESP32 support:** Ships with development resources and official example sketches for `arduino-esp32`.

## Electrical & Optical Specifications

| Parameter | Specification |
| :--- | :--- |
| **Operating Voltage** | `3.3 V` |
| **Interface** | 3-wire SPI / 4-wire SPI |
| **Display Color** | Black, White (`2` grey levels) |
| **Full Refresh Time** | `8 s` (model-dependent; see panel table below) |
| **Refresh Power** | `26.4 mW` (typical) |
| **Standby Power** | `< 0.017 mW` |
| **Viewing Angle** | `> 170°` |

## TTGO T5 Panel Size Comparison

Depending on your enclosure and update requirements, the T5 e-ink series is available in four common monochrome panel sizes:

| Panel Size | Colors & Grey Level | Resolution | Active Display Area (mm) | Outline Dimensions (mm) | Full Refresh | Partial Refresh | Interface |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1.54" E-Ink** *(ID: 1287925)* | Black, White (2) | `200 × 200` | `27.60 × 27.60` | `31.8 × 37.3` | `2 s` | `0.3 s` | SPI |
| **2.13" E-Ink** | Black, White (2) | `250 × 122` | `48.55 × 23.71` | `59.2 × 29.2` | `2 s` | `0.3 s` | SPI |
| **2.7" E-Ink** | Black, White (2) | `264 × 176` | `57.29 × 38.19` | `70.4 × 45.8` | `6 s` | `N/A` | SPI |
| **2.9" E-Ink** | Black, White (2) | `296 × 128` | `66.89 × 29.05` | `79.0 × 36.7` | `2 s` | `0.3 s` | SPI |

### Choosing Between Full & Partial Refresh

- If you are building a live clock, counter, or menu that updates frequently without flashing the entire screen black-and-white every few seconds, pick one of the **`0.3 s` partial-refresh** panels (**`1.54"`**, **`2.13"`**, or **`2.9"`**).
- The **`2.7"`** panel (`264 × 176`) offers extra vertical resolution for multi-line status screens, at the trade-off of slower **`6 s` full refreshes** and no partial refresh (`N/A`). Even on partial-refresh panels, perform a full refresh periodically to clear ghosting.

## Official Firmware & Examples

Official test sketches, board definitions, and pin mappings for all TTGO T5 revisions are maintained in LilyGO's GitHub repository:

- [Xinyuan-LilyGO/LilyGo-T5-ink-series](https://github.com/Xinyuan-LilyGO/LilyGo-T5-ink-series)
