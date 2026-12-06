---
title: Why my LED matrix drew B as D
tag: Bug
state: planned
date:
summary: Font resampling on a 64x32 LED panel, and the switch to native-size bitmap fonts.
---

## Symptom

The data was right and the panel was wrong: letters and digits came out misdrawn, and a B could look like a D.

## Cause

The 8-pixel arcade font was being rendered below its native size. At 64 by 32 pixels there is no room for resampling to be "close enough".

## Fix

Native-size bitmap fonts (5x7, 6x9 and 4x6 BDF), and the arcade font only at exactly 8 pixels.

> TODO: before and after photos of the panel.
