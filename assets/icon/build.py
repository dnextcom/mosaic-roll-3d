"""Icons and splash of the Android app, from the azulejo of public/icon-512.png. Run with: python3 assets/icon/build.py (needs Pillow)"""
import glob
import os

from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
BLUE = '#1e3f79'
tile = Image.open(os.path.join(ROOT, 'public', 'icon-512.png')).convert('RGBA')


def disc(image):
    """Cut round, drawn four times larger so that its edge is smooth."""
    mask = Image.new('L', [n * 4 for n in image.size], 0)
    ImageDraw.Draw(mask).ellipse((0, 0, *mask.size), fill=255)
    out = image.copy()
    out.putalpha(mask.resize(image.size, Image.LANCZOS))
    return out


def save(image, *path):
    file = os.path.join(RES, *path)
    os.makedirs(os.path.dirname(file), exist_ok=True)
    image.save(file, optimize=True)


def write(text, *path):
    with open(os.path.join(RES, *path), 'w') as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n' + text)


for density, size in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
    small = tile.resize((size, size), Image.LANCZOS)
    save(small, f'mipmap-{density}', 'ic_launcher.png')
    save(disc(small), f'mipmap-{density}', 'ic_launcher_round.png')
    # Phones cut the icon to their own shape and only show its middle, two thirds of it: exactly one tile.
    # Around it goes on with its neighbours, as on a wall
    one = tile.resize((size * 3 // 2, size * 3 // 2), Image.LANCZOS)
    whole = Image.new('RGBA', (size * 9 // 4, size * 9 // 4))
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            whole.paste(one, tuple((whole.width - one.width) // 2 + k * one.width for k in (x, y)))
    save(whole, f'mipmap-{density}', 'ic_launcher_foreground.png')

for old in [*glob.glob(os.path.join(RES, 'drawable*', 'splash.png')), *glob.glob(os.path.join(RES, 'drawable*', 'ic_launcher_*.xml'))]:
    os.remove(old)
save(disc(tile), 'drawable', 'splash_logo.png')
write(f'<resources>\n    <color name="ic_launcher_background">{BLUE}</color>\n</resources>\n', 'values', 'ic_launcher_background.xml')
write('''<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/ic_launcher_background" />
    <item android:width="200dp" android:height="200dp" android:gravity="center">
        <bitmap android:src="@drawable/splash_logo" android:gravity="fill" />
    </item>
</layer-list>
''', 'drawable', 'splash.xml')
