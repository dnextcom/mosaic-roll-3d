# Draws the title mural, a moonlit Mediterranean courtyard in flat glazes and ink lines.
# Usage: python3 scripts/patio.py  → patio.svg (landscape) and patio-alto.svg (phones held upright)
import math

INK = '#1b1426'
out = []


def add(tag, **attrs):
    out.append(f'<{tag} ' + ' '.join(f'{k.replace("_", "-")}="{v}"' for k, v in attrs.items()) + '/>')


def path(d, fill, width=5, **more):
    add('path', d=d, fill=fill, stroke=INK, stroke_width=width, stroke_linejoin='round', stroke_linecap='round', **more)


def rect(x, y, w, h, fill, width=5):
    path(f'M{x} {y}h{w}v{h}h{-w}Z', fill, width)


def circle(x, y, r, fill, width=5):
    add('circle', cx=round(x, 1), cy=round(y, 1), r=r, fill=fill, stroke=INK, stroke_width=width)


def star(x, y, r, points, inner, fill, width=4):
    d = ' '.join(f'{x + math.cos(a) * q:.1f} {y + math.sin(a) * q:.1f}' for i in range(points * 2)
                 for a, q in [(i * math.pi / points - math.pi / 2, r if i % 2 == 0 else r * inner)])
    path(f'M{d}Z', fill, width)


def horseshoe(x, base, r, height, fill, width=5):
    cy, spring = base - height, .42
    dx, dy = r * math.cos(spring), r * math.sin(spring)
    path(f'M{x - dx:.1f} {base}V{cy + dy:.1f}A{r} {r} 0 1 1 {x + dx:.1f} {cy + dy:.1f}V{base}Z', fill, width)


def cypress(x, base, h, fill='#14724a'):
    w = h * .13
    path(f'M{x - 5} {base}v-{h * .1:.0f}h10v{h * .1:.0f}Z', '#7f3220')
    path(f'M{x} {base - h}C{x + w * 1.1:.0f} {base - h * .6:.0f} {x + w * 1.2:.0f} {base - h * .15:.0f} {x} {base - h * .07:.0f}C{x - w * 1.2:.0f} {base - h * .15:.0f} {x - w * 1.1:.0f} {base - h * .6:.0f} {x} {base - h}Z', fill)
    path(f'M{x} {base - h * .8:.0f}q{w * .5:.0f} {h * .3:.0f} 0 {h * .6:.0f}', 'none', 3)


def house(x, base, w, h, roof='#cf4f2c', wall='#fbf4e2', door='#1d4fb8', lit=True):
    rect(x, base - h, w, h, wall)
    path(f'M{x - 12} {base - h}L{x + w * .12:.0f} {base - h - 34}H{x + w * .88:.0f}L{x + w + 12} {base - h}Z', roof)
    for i in range(1, int(w // 26)):
        path(f'M{x + i * 26} {base - h}v-30', 'none', 3)
    horseshoe(x + w * .28, base, w * .12, w * .2, door)
    for i, (px, py) in enumerate([(.7, .3), (.3, .3), (.7, .62)]):
        rect(round(x + w * px - 13), round(base - h + h * py - 6), 26, 32, '#ffd479' if lit and i != 1 else '#152c6b', 4)


def orange_tree(x, base, r):
    path(f'M{x - 9} {base}l3 -{r * 1.1:.0f}h12l3 {r * 1.1:.0f}Z', '#7f3220')
    top = base - r * 1.75
    d = ''.join(f'{"M" if i == 0 else ""}{x + math.cos(a) * r:.0f} {top + math.sin(a) * r * .9:.0f}' + (f'A{r * .36:.0f} {r * .36:.0f} 0 0 1 ' if i < 10 else '')
                for i, a in enumerate(i * math.tau / 10 for i in range(11)))
    path(d + 'Z', '#1c8f5e')
    for i in range(9):
        a, q = i * 2.4, r * (.25 + .55 * ((i * 5) % 9) / 9)
        circle(x + math.cos(a) * q, top + math.sin(a) * q * .85, r * .13, '#f2811d', 4)
    path(f'M{x - r * .62:.0f} {top - r * .3:.0f}q{r * .1:.0f} -{r * .25:.0f} {r * .35:.0f} -{r * .36:.0f}', 'none', 3)


def tile(x, y, s):
    rect(x, y, s, s, '#f7ebcf', 4)
    h = s / 2
    for sx, sy, a in ((x, y, 0), (x + s, y, 90), (x + s, y + s, 180), (x, y + s, 270)):
        out.append(f'<path transform="translate({sx} {sy}) rotate({a})" d="M0 0H{s * .3:.0f}A{s * .3:.0f} {s * .3:.0f} 0 0 1 0 {s * .3:.0f}Z" fill="#1c8f5e" stroke="{INK}" stroke-width="3"/>')
    star(x + h, y + h, s * .36, 8, .74, '#1d4fb8', 3)
    circle(x + h, y + h, s * .12, '#efa823', 3)


def pot(x, base, s, glaze):
    path(f'M{x - s * .42:.0f} {base}L{x - s * .55:.0f} {base - s * .8:.0f}H{x + s * .55:.0f}L{x + s * .42:.0f} {base}Z', glaze)
    rect(round(x - s * .64), round(base - s), round(s * 1.28), round(s * .24), '#cf4f2c')
    for i in range(9):
        a = math.pi + (i + .5) * math.pi / 9
        q = s * (.55 + .28 * (i % 2))
        circle(x + math.cos(a) * q, base - s * 1.1 + math.sin(a) * q, s * .25, '#1c8f5e', 4)
    for i in range(5):
        a = math.pi + (i + .7) * math.pi / 5.4
        star(x + math.cos(a) * s * .72, base - s * 1.18 + math.sin(a) * s * .7, s * .2, 5, .55, '#e2453a', 4)


def save(name, width, height):
    with open(name, 'w') as file:
        file.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" preserveAspectRatio="xMidYMax slice">' + ''.join(out) + '</svg>\n')
    out.clear()


def landscape():
    # Night sky: broad glaze bands around the moon.
    add('rect', width=1600, height=900, fill='#152c6b')
    for r, tone in ((620, '#19357f'), (450, '#1d3f96'), (300, '#234cb0')):
        add('circle', cx=1230, cy=190, r=r, fill=tone)
    circle(1230, 190, 96, '#ffe9ae', 6)
    path('M1262 118A78 78 0 1 0 1300 236A64 64 0 1 1 1262 118Z', '#ffd479', 0)
    for x, y, r in ((120, 90, 15), (300, 200, 9), (420, 70, 12), (560, 150, 8), (700, 60, 14), (880, 120, 9), (1010, 70, 12), (1460, 90, 14), (1530, 250, 9),
                    (60, 280, 9), (1060, 240, 8), (220, 40, 8), (1390, 330, 8), (470, 260, 7)):
        star(x, y, r, 4, .42, '#ffe9ae', 3)

    # Hills and the white village.
    path('M-20 560Q180 400 420 500T860 470T1290 480T1640 420V760H-20Z', '#1b3f8c')
    path('M-20 640Q260 520 540 590T1080 570T1640 540V800H-20Z', '#1a6f6a')
    for args in ((30, 690, 150, 150), (150, 700, 170, 210), (1240, 690, 170, 190), (1390, 700, 180, 140), (335, 700, 130, 120), (1120, 700, 130, 110)):
        house(*args)
    for x, h in ((20, 330), (318, 250), (480, 200), (1098, 210), (1228, 300), (1580, 340)):
        cypress(x, 710, h)

    # Low courtyard wall, tiled skirting and clay floor.
    rect(-20, 690, 1640, 60, '#fbf4e2')
    rect(-20, 678, 1640, 20, '#1d4fb8')
    for i in range(24):
        tile(-10 + i * 68, 740, 68)
    rect(-20, 806, 1640, 120, '#b9562f')
    for i in range(15):
        x = -40 + i * 120
        path(f'M{x} 806L{(x - 800) * 1.35 + 800:.0f} 910', 'none', 3)
    path('M-20 850H1640', 'none', 3)

    orange_tree(120, 830, 92)
    orange_tree(1480, 830, 100)
    pot(262, 850, 62, '#1d4fb8')
    pot(1336, 852, 66, '#efa823')

    # The arcade that frames the scene.
    for side in (0, 1):
        flip = '' if side == 0 else ' transform="translate(1600 0) scale(-1 1)"'
        out.append(f'<g{flip}>')
        path('M-20 -20H300C190 10 96 90 78 250H64V900H-20Z', '#fbf4e2', 6)
        path('M-20 -20H262C160 14 74 96 58 250', 'none', 4)
        rect(-20, 250, 98, 26, '#efa823')
        rect(-20, 276, 92, 14, '#cf4f2c')
        for i in range(5):
            tile(-4, 560 + i * 68, 68)
        out.append('</g>')
    save('patio.svg', 1600, 900)


def upright():
    add('rect', width=900, height=1900, fill='#152c6b')
    for r, tone in ((900, '#19357f'), (660, '#1d3f96'), (430, '#234cb0')):
        add('circle', cx=690, cy=800, r=r, fill=tone)
    circle(690, 940, 104, '#ffe9ae', 6)
    path('M725 862A84 84 0 1 0 766 990A69 69 0 1 1 725 862Z', '#ffd479', 0)
    for x, y, r in ((90, 70, 15), (820, 90, 13), (60, 420, 10), (840, 480, 12), (70, 800, 11), (330, 960, 12), (180, 1000, 9), (470, 1040, 9), (850, 720, 9), (450, 30, 9)):
        star(x, y, r, 4, .42, '#ffe9ae', 3)
    path('M-20 1260Q180 1080 420 1190T920 1120V1500H-20Z', '#1b3f8c')
    path('M-20 1340Q260 1230 520 1290T920 1250V1500H-20Z', '#1a6f6a')
    for args in ((60, 1470, 170, 170), (210, 1480, 180, 240), (560, 1470, 180, 210), (720, 1480, 180, 160), (400, 1480, 130, 130)):
        house(*args)
    for x, h in ((46, 340), (392, 270), (545, 320), (872, 360)):
        cypress(x, 1490, h)
    rect(-20, 1480, 940, 70, '#fbf4e2')
    rect(-20, 1466, 940, 22, '#1d4fb8')
    for i in range(12):
        tile(-10 + i * 78, 1540, 78)
    rect(-20, 1616, 940, 300, '#b9562f')
    for i in range(12):
        x = -60 + i * 100
        path(f'M{x} 1616L{(x - 450) * 1.7 + 450:.0f} 1910', 'none', 3)
    for y in (1680, 1775):
        path(f'M-20 {y}H920', 'none', 3)
    orange_tree(92, 1680, 112)
    orange_tree(812, 1690, 120)
    pot(262, 1692, 70, '#1d4fb8')
    pot(640, 1700, 74, '#efa823')
    save('patio-alto.svg', 900, 1900)


landscape()
upright()
