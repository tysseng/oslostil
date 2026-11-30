

# =====================================================================================================
# Vintage subway (`subway-vintage`): two teak cars, TRAIN_PPM 10, from subways.py (`metro_vintage`, VT).
# =====================================================================================================
# Redrawn on the grid, not downscaled. Same scale as subway-new (units / 2.5, y = units / 2.5 − 12.8), so the
# wheel bottoms (262) land on the canvas bottom (92). Front on the LEFT: it arrives from the right at the end of
# Valkyrien, driving left (the body is symmetric, so only the lamp light says which end leads):
# the head lamps light warm white with a short beam ahead, the rear lamps red (ART_BRIEF «Pixel vehicle details»).
# The lamps themselves are never seen from the side (Joakim, 30 Nov): only their housings, one on the roof and one
# under the cab window, at both ends of each car; the light comes out of the end faces on the light layer, only at
# the train's outer ends (the coupled ends stay unlit).
# Every pane is lit warm yellow and glows, like the other subways. Two swappable window layers (Joakim, 30 Nov),
# aligned with the 1× sprite: `-windows-yellow.png` (the panes as in the sprite) and `-windows-green.png` (the
# panes in the ghost sprite's greens), each with its glow: `-glow.png` (warm) and `-glow-green.png` (the ghost's
# glow recipe from tools/sprites/ghost.py: colour (55, 255, 100), alpha min(230, 0.85·blur6 + 0.45·blur2)).
# The destination plate is too small for
# «HOLMENKOLLEN» in the 3 × 5 font, so it carries dots that read as writing.
VT = dict(teak='#a5582c', teak_hi='#c4763f', teak_lo='#7a3e1d', line='#5a2c14', door='#944e27',
          roof='#8a8f96', roof_hi='#aab0b6', roof_lo='#6a6f76', lamp='#55595f', plate='#efe6cc', plate_ink='#2a1e14',
          under='#2e2a27', bogie='#33302d', coupler='#2a2d34')
V_CAR, V_GAP, V_PAD = 316, 10, 4  # 792 units → 316; gap 26 → 10; the lip and lamp housings stick out 4 past the ends
V_W2 = 2 * V_PAD + 2 * V_CAR + V_GAP   # 650 → 325 game px
V_BODY = (18, 78)                 # body top (76 units, under the roof lip) / bottom (226)
V_WIN = (26, 50)                  # pane top / bottom (96 … 158 units), ink outline included
V_WIDE, V_NARROW = 36, 20         # wide end doors (86 units, widened to fit three 8 px panes), middle door (50)
V_DOOR_Y = 24                     # door top: one teak row under the roof lip
# car-local x (left half; the right half is its mirror, x → V_CAR − x − w)
V_DOORS = [(14, V_WIDE)]          # the middle door is centred: (V_CAR − V_NARROW) / 2
V_WINS = [(52, 14), (72, 34), (112, 34)]   # one narrow by the end door, two wide towards the middle
V_POSTS = [68, 108]               # 2 px dividers centred in the 6 px gaps between the panes
V_CAB = 10                        # cab window runs from the corner (no post) to x = 10
V_BOGIES = [60, V_CAR - 60]       # bogie(x + 150), bogie(x + L − 150)
# pane colours: warm yellow (subways.lit_window) and the ghost's greens (tools/sprites/ghost.py)
V_YELLOW = dict(lit=MX['lit'], lit_hi=MX['lit_hi'], pole=MX['pole'], shine=SHINE, bend=mix(MX['lit'], '#ffffff', .22))
V_GREEN = dict(lit='#a4ebc1', lit_hi='#d4ffe3', pole='#498b75', shine=mix('#a4ebc1', '#ffffff', .25),
               bend=mix('#a4ebc1', '#ffffff', .22))


def v_mirror(x, w):
    return V_CAR - x - w


def v_pane(c, x, y, w, h, glass, shine=True, pole=True):
    """Square lit pane (subways.lit_window, rx 2 → square on the grid): warm glass in a 2 px ink frame, a lighter
    top third, a grab pole and one white reflection leaning top-right → bottom-left (the same way on every pane).
    The narrow door panes (4 px of glass) keep only the glass and the lighter top."""
    c.rect(x, y, w, h, glass['lit'], outline=INK)
    c.rect(x + 2, y + 2, w - 4, 6, glass['lit_hi'])
    iw, ih = w - 4, h - 4
    if pole and w >= 14:
        px = x + 2 * max(1, round(w * .3 / 2))
        c.rect(px, y + 2 * round(h * .45 / 2), 2, h - 2 * round(h * .45 / 2) - 2, glass['pole'])
    if shine and w >= 12:
        inner = Image.new('L', (c.w, c.h), 0)
        ImageDraw.Draw(inner).rectangle([x + 2, y + 2, x + w - 3, y + h - 3], fill=255)
        ix, iy = x + 2, y + 2
        c.poly([(ix + iw * .55, iy), (ix + iw * .72, iy), (ix + iw * .45, iy + ih), (ix + iw * .28, iy + ih)], glass['shine'], clip=inner)


def v_door(c, x, w, glass):
    """Teak door from under the roof lip to the sill: wide ones with three narrow panes and two dividers, the middle
    one with a single pane; vertical planks below the panes."""
    y0, y1 = V_DOOR_Y, V_BODY[1]
    c.rect(x, y0, w, y1 - y0, VT['door'], outline=INK)
    if w == V_WIDE:
        panes, pw, planks = [x + 4, x + 14, x + 24], 8, [x + 12, x + 22]
    else:
        panes, pw, planks = [x + 4], 12, [x + 6, x + 12]
    for px in panes:
        v_pane(c, px, V_WIN[0], pw, V_WIN[1] - V_WIN[0], glass, shine=pw >= 12, pole=False)
    for px in planks:
        c.rect(px, 56, 2, 20, VT['line'])


def vintage_car(glass=V_YELLOW):
    """One teak car (symmetric, double-ended), car-local, without the roof (drawn over the whole train)."""
    c = Canvas2x(V_CAR, 92)
    t, b = V_BODY
    c.rect(0, t, V_CAR, b - t, VT['teak'])
    c.rect(0, t, V_CAR, 6, VT['teak_lo'])                          # shadow under the roof
    c.rect(0, 24, V_CAR, 2, VT['teak_hi'])
    c.rect(0, 52, V_CAR, 2, VT['teak_hi'])                         # belt rail under the windows
    c.rect(0, 54, V_CAR, 2, VT['line'])
    x0, x1 = V_DOORS[0][0] + V_WIDE, v_mirror(*V_DOORS[0])
    for y in (60, 66):                                             # boards, only in the two middle parts
        c.rect(x0, y, x1 - x0, 2, VT['line'])
    c.rect(0, 72, V_CAR, b - 72, VT['teak_lo'])                    # sill
    c.frame(0, t, V_CAR, b - t, INK)
    mid = ((V_CAR - V_NARROW) // 2, V_NARROW)
    doors = V_DOORS + [(v_mirror(*V_DOORS[0]), V_WIDE), mid]
    wins = V_WINS + [(v_mirror(x, w), w) for x, w in V_WINS]
    posts = V_POSTS + [V_CAR - p - 2 for p in V_POSTS]
    # ART_BRIEF rule 6: windows never behind a door, never overlapping each other
    for wx, ww in wins + [(0, V_CAB), (V_CAR - V_CAB, V_CAB)]:
        for dx, dw in doors:
            assert wx + ww + 2 <= dx or wx >= dx + dw + 2, f'vintage: window {wx} overlaps door {dx}'
    ws = sorted(wins)
    for (a, aw), (b_, _) in zip(ws, ws[1:]):
        assert a + aw + 4 <= b_, f'vintage: windows {a} and {b_} overlap'
    for p in posts:
        c.rect(p, 24, 2, 48, VT['line'])
    for wx, ww in sorted(wins):
        v_pane(c, wx, V_WIN[0], ww, V_WIN[1] - V_WIN[0], glass)
    for ex in (0, V_CAR - V_CAB):   # short cab windows: the glass runs into the corner, no post (the body outline closes it)
        v_pane(c, ex, V_WIN[0], V_CAB, V_WIN[1] - V_WIN[0], glass, shine=False, pole=False)
        c.rect(2 if ex == 0 else V_CAR - 4, V_WIN[0] + 2, 2, V_WIN[1] - V_WIN[0] - 4, glass['bend'])   # glass bending round
    for x in (0, V_CAR - 2):
        c.rect(x, t, 2, b - t, INK)
    for dx, dw in doors:
        v_door(c, dx, dw, glass)
    return c


def v_bogie(c, cx):
    c.rect(cx - 32, 72, 64, 10, VT['bogie'], outline=INK)
    for wx in (cx - 18, cx + 18):
        c.circle(wx, 84, 8, MX['tyre'], outline=INK)
        c.circle(wx, 84, 3, MX['hub'])


def v_housing(c, x, y, h, col):
    c.rect(x, y, 8, h, col, outline=INK)


def vintage_train(glass=V_YELLOW):
    c = Canvas2x(V_W2, 92)
    xs = [V_PAD, V_PAD + V_CAR + V_GAP]
    for x in xs:   # bogies behind the body
        for bx in V_BOGIES:
            v_bogie(c, x + bx)
    c.rect(xs[0] + V_CAR - 2, 70, V_GAP + 4, 6, VT['coupler'], outline=INK)   # coupler, no gangway
    ends = [xs[0], xs[0] + V_CAR, xs[1], xs[1] + V_CAR]                        # lamp housings at both ends of each car
    for e in ends:
        v_housing(c, e - 4, 2, 10, VT['lamp'])                                 # on the roof (the roof hides its foot)
    for x in xs:
        c.paste(vintage_car(glass), x, 0)
    for e in ends:
        v_housing(c, e - 4, 54, 8, VT['teak_lo'])                              # under the cab window
    for x in xs:
        # grey roof: a raised part with flat sides whose top curves down at both ends, over a low roof band
        c.rect(x, 12, V_CAR, 6, VT['roof_lo'], outline=INK)
        pts = [(x, 14)] + quad((x, 14), (x + 2, 4), (x + 26, 4), 8) + [(x + V_CAR - 26, 4)] \
            + quad((x + V_CAR - 26, 4), (x + V_CAR - 2, 4), (x + V_CAR, 14), 8)
        m = c.poly(pts, VT['roof'])
        c.rect(x, 6, V_CAR, 2, VT['roof_hi'], clip=m)
        c.rect(x, 10, V_CAR, 2, VT['roof_lo'], clip=m)
        c.outline_mask(m, INK)
        c.rect(x, 12, V_CAR, 2, INK)                                           # the raised part's bottom edge
        c.rect(x - 4, 16, V_CAR + 8, 6, VT['roof_lo'], outline=INK)            # thin lip at the bottom
        # destination plate over the middle door, dots for writing
        px = x + V_CAR // 2 - 18
        c.rect(px, 8, 36, 10, VT['plate'], outline=INK)
        for k, on in enumerate('XX.XXX.X.XXX.X'):
            if on == 'X':
                c.rect(px + 4 + 2 * k, 12, 2, 2, VT['plate_ink'])
        c.rect(x + 100, 78, 114, 6, VT['under'], outline=INK)                  # underfloor box
    return c


def vintage_light(one, box):
    """Lamp light on a canvas padded PAD (16) round the 1× sprite: the light comes out of the end faces of the
    housings. Front (left): warm white halos and a short beam ahead from the lower lamp; rear (right): equally
    strong red halos, no beam. Smooth, never dithered."""
    P = 16
    W, Hh = one.width + 2 * P, one.height + 2 * P
    ox, oy = box[0] / 2 - P, box[1] / 2 - P                   # 1× sprite origin in master/2 coordinates, minus padding
    fx, rx = V_PAD / 2 - 2 - ox, (V_W2 - V_PAD) / 2 + 2 - ox   # just outside the housings' end faces (front, rear)
    ys = [(2 + 12) / 4 - oy, (54 + 62) / 4 - oy]              # roof lamp, lower lamp
    k = 4
    out = np.zeros((Hh, W, 4))

    def glow(draw, blur, strength, colour):
        m = Image.new('L', (W * k, Hh * k), 0)
        draw(ImageDraw.Draw(m))
        m = m.resize((W, Hh), Image.BOX).filter(ImageFilter.GaussianBlur(blur))
        a = np.array(m, float) / 255 * strength
        out[..., :3] = out[..., :3] * (1 - a[..., None]) + np.array(colour, float) * a[..., None]
        out[..., 3] = out[..., 3] * (1 - a) + a

    warm, red, hot_f, hot_r = (255, 236, 186), (255, 60, 52), (255, 248, 225), (255, 150, 140)
    cy = ys[1]
    glow(lambda d: d.polygon([(fx * k, (cy - 1.5) * k), (fx * k, (cy + 1.5) * k), (0, (cy + 7) * k), (0, (cy - 5) * k)], fill=255), 2.5, .75, warm)
    fade = np.clip((np.arange(W) - 1) / max(fx - 1, 1), 0, 1) ** .7   # the beam fades out before the edge
    out[..., 3] *= fade[None, :]
    for cx, col, hot in ((fx, warm, hot_f), (rx, red, hot_r)):
        for y in ys:
            glow(lambda d: d.ellipse([(cx - 5) * k, (y - 5) * k, (cx + 5) * k, (y + 5) * k], fill=255), 3, .9, col)
            glow(lambda d: d.ellipse([(cx - 2) * k, (y - 2) * k, (cx + 2) * k, (y + 2) * k], fill=255), 1.2, .85, hot)
    img = np.zeros((Hh, W, 4), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


def ghost_glow(mask, pad=GLOW_PAD):
    """tools/sprites/ghost.py `glow`, applied to the window mask: green (55, 255, 100),
    alpha min(230, 0.85 · blur 6 + 0.45 · blur 2), padded `pad`."""
    a = np.zeros((mask.shape[0] + 2 * pad, mask.shape[1] + 2 * pad), np.uint8)
    a[pad:pad + mask.shape[0], pad:pad + mask.shape[1]] = mask.astype(np.uint8) * 255
    al = Image.fromarray(a)
    soft = np.array(al.filter(ImageFilter.GaussianBlur(6)), float)
    near = np.array(al.filter(ImageFilter.GaussianBlur(2)), float)
    out = np.zeros(a.shape + (4,), np.uint8)
    out[..., :3] = (55, 255, 100)
    out[..., 3] = np.minimum(230, np.round(soft * .85 + near * .45)).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def build_vintage(out: Path, name='subway-vintage'):
    c = vintage_train()
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    half = reduce(c.img)
    box = half.getbbox()
    one = half.crop(box)
    assert box[3] == 46, 'wheel bottoms must be on the last row'
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    G = window_glow(one)
    G.save(out / f'{name}-glow.png')
    # window layers: the green train differs from the yellow one only in its panes; those pixels are the layers
    cg = vintage_train(V_GREEN)
    assert check_grid(cg) == 0
    green = reduce(cg.img).crop(box)
    ya, ga = np.array(one), np.array(green)
    win = (ya != ga).any(axis=2)
    for col, arr in (('yellow', ya), ('green', ga)):
        layer = np.zeros_like(arr)
        layer[win] = arr[win]
        Image.fromarray(layer, 'RGBA').save(out / f'{name}-windows-{col}.png')
    GG = ghost_glow(win)
    GG.save(out / f'{name}-glow-green.png')
    Lg = vintage_light(one, (box[0] * 2, box[1] * 2))
    Lg.save(out / f'{name}-light.png')
    sx = (V_PAD + V_CAR // 2 - 18) // 2 - box[0]
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'subway-vintage',
            'front': 'left', 'sign': [sx, 8 // 2 - box[1], 18, 5], 'roof': (92 - 4) // 2,
            'glow': {'file': f'{name}-glow.png', 'cell': list(G.size), 'padding': GLOW_PAD},
            'windows': {'yellow': f'{name}-windows-yellow.png', 'green': f'{name}-windows-green.png'},
            'glow_green': {'file': f'{name}-glow-green.png', 'cell': list(GG.size), 'padding': GLOW_PAD},
            'light': {'file': f'{name}-light.png', 'cell': list(Lg.size), 'padding': 16}}
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one
