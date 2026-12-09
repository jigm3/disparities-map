"""Shrink committed doc screenshots: 256-color palette PNG, no dithering (about a third of the size).

    python3 scripts/shrink-png.py docs/styles/*.png
"""
import sys
from PIL import Image

for f in sys.argv[1:]:
    Image.open(f).convert('RGB').quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(f, optimize=True)
