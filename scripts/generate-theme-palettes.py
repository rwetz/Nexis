#!/usr/bin/env python3
"""Generate the Nexis theme set.

Every Nexis theme is cut from one shared OKLCH ramp (DARK/LIGHT below): the
lightness steps are identical across the set, and only hue and chroma change
per theme. That is what makes the six read as a family rather than six
unrelated palettes, and it is why every one of them lands on the same
contrast profile.

Run it to regenerate `src/modules/theme/themes/<id>.ts` in place:

    python3 scripts/generate-theme-palettes.py

It refuses to emit anything if a palette drops below a contrast floor, so a
tweak that makes something unreadable fails here rather than in review. The
same floors are asserted at test time in themes.contrast.test.ts — the .ts
files are the shipped artefact, this script is how they were derived.
"""
import math, os, sys

# ---------- OKLCH -> sRGB ----------
def _f(x):
    return 12.92 * x if x <= 0.0031308 else 1.055 * (x ** (1 / 2.4)) - 0.055

def oklch_to_rgb(L, C, h):
    hr = math.radians(h)
    a, b = C * math.cos(hr), C * math.sin(hr)
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return r, g, bl

def in_gamut(rgb, eps=1e-4):
    return all(-eps <= c <= 1 + eps for c in rgb)

def hex_of(L, C, h):
    """Clip chroma until the colour fits sRGB, then emit #rrggbb."""
    lo, hi = 0.0, C
    if not in_gamut(oklch_to_rgb(L, C, h)):
        for _ in range(30):
            mid = (lo + hi) / 2
            if in_gamut(oklch_to_rgb(L, mid, h)):
                lo = mid
            else:
                hi = mid
        C = lo
    r, g, b = oklch_to_rgb(L, C, h)
    out = []
    for c in (r, g, b):
        v = _f(min(1.0, max(0.0, c)))
        out.append(round(v * 255))
    return "#%02x%02x%02x" % tuple(out)

# ---------- WCAG contrast ----------
def _lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def relum(hx):
    h = hx.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)

def contrast(a, b):
    la, lb = relum(a), relum(b)
    if la < lb:
        la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)

# ---------- the ramp ----------
# One ramp shared by every theme in the set: only hue and chroma change.
# L values are OKLCH lightness; the resulting WCAG contrasts are asserted below.
DARK = {
    "background":  (0.180, 0.012, "base"),
    "sidebar":     (0.155, 0.012, "base"),
    "card":        (0.215, 0.013, "base"),
    "popover":     (0.215, 0.013, "base"),
    "secondary":   (0.262, 0.014, "base"),
    "muted":       (0.262, 0.014, "base"),
    "accent":      (0.288, 0.016, "base"),
    "foreground":  (0.928, 0.012, "base"),
    "mutedFg":     (0.700, 0.018, "base"),
    "primary":     (0.760, "acc",  "accent"),
    "destructive": (0.660, 0.170, 25.0),
}
LIGHT = {
    "background":  (0.980, 0.006, "base"),
    "sidebar":     (0.958, 0.007, "base"),
    "card":        (1.000, 0.000, "base"),
    "popover":     (1.000, 0.000, "base"),
    "secondary":   (0.936, 0.011, "base"),
    "muted":       (0.936, 0.011, "base"),
    "accent":      (0.922, 0.014, "base"),
    "foreground":  (0.268, 0.020, "base"),
    "mutedFg":     (0.512, 0.020, "base"),
    "primary":     (0.520, "acc",  "accent"),
    "destructive": (0.505, 0.190, 27.0),
}

# ANSI slot hues (deg) — shifted per theme by `ansiShift`.
ANSI_HUES = [None, 27.0, 145.0, 85.0, 255.0, 320.0, 195.0, None]

# ANSI lightness ramp, shared across the set.
ANSI_DARK = {"norm": 0.705, "bright": 0.820, "black": 0.265,
             "brightBlack": 0.470, "white": 0.855, "brightWhite": 0.960}
ANSI_LIGHT = {"norm": 0.560, "bright": 0.485, "black": 0.300,
              "brightBlack": 0.500, "white": 0.552, "brightWhite": 0.290}

THEMES = [
    # id, name, description, baseHue, baseCmul, accentHue, accentC,
    # ansiShift, ansiC, editor
    ("aurelian", "Aurelian", "Warm gold over deep umber: low glare, long sessions.",
     70.0, 1.0, 78.0, 0.150, -4.0, 0.140, ("atomone", "xcode-light")),
    ("cinder", "Cinder", "Near-neutral graphite with one restrained steel accent.",
     250.0, 0.30, 244.0, 0.070, 0.0, 0.110, ("github-dark", "github-light")),
    ("halcyon", "Halcyon", "Indigo and violet: the Nexis signature palette.",
     291.0, 1.0, 292.0, 0.170, 4.0, 0.145, ("aura", "github-light")),
    ("meridian", "Meridian", "Deep marine blue under a bright cobalt accent.",
     255.0, 1.0, 259.0, 0.160, 2.0, 0.138, ("tokyo-night", "github-light")),
    ("thicket", "Thicket", "Forest greens with a moss accent: quiet and matte.",
     152.0, 1.0, 150.0, 0.140, -3.0, 0.132, ("atomone", "github-light")),
    ("vermillion", "Vermillion", "Clay and rose over charcoal: warm, high energy.",
     18.0, 1.0, 22.0, 0.160, 3.0, 0.148, ("aura", "xcode-light")),

    # ── The loud half of the set ────────────────────────────────────────────
    # Same ramp, same lightness steps, same floors — the only thing turned up
    # is chroma. `baseCmul` above 1.0 saturates the *surfaces*, so the
    # background stops being a neutral grey and becomes a colour, which is
    # what actually makes a theme read as loud. The contrast checks below are
    # unchanged and still gate the emit: these are vivid, not unreadable.
    ("hotwire", "Hotwire", "Live-wire scarlet over saturated oxblood.",
     14.0, 1.9, 12.0, 0.190, 2.0, 0.180, ("aura", "xcode-light")),
    ("tangerine", "Tangerine", "Molten orange on a burnt, glowing ground.",
     44.0, 1.9, 48.0, 0.180, -2.0, 0.175, ("atomone", "xcode-light")),
    ("sulfur", "Sulfur", "Citron and brimstone: acidic yellow-green.",
     98.0, 1.8, 95.0, 0.175, 3.0, 0.180, ("atomone", "github-light")),
    ("acid", "Acid", "Chartreuse burn-in over a deep green CRT.",
     132.0, 1.8, 128.0, 0.185, -3.0, 0.185, ("aura", "github-light")),
    ("absinthe", "Absinthe", "Spring green and wormwood, faintly toxic.",
     168.0, 1.8, 165.0, 0.175, 2.0, 0.175, ("atomone", "github-light")),
    ("cyanotype", "Cyanotype", "Blueprint cyan on saturated Prussian blue.",
     202.0, 1.9, 198.0, 0.180, -2.0, 0.178, ("tokyo-night", "github-light")),
    ("glacier", "Glacier", "Ice blue under a hard, bright edge.",
     240.0, 1.8, 218.0, 0.175, 2.0, 0.172, ("tokyo-night", "github-light")),
    ("ultramarine", "Ultramarine", "Pigment-dense blue, straight from the tube.",
     274.0, 2.0, 272.0, 0.185, 3.0, 0.180, ("aura", "github-light")),
    ("ultraviolet", "Ultraviolet", "Blacklight magenta over a plum void.",
     306.0, 2.0, 310.0, 0.190, 4.0, 0.185, ("aura", "github-light")),
    ("synthwave", "Synthwave", "Hot pink on deep purple: grid, horizon, sunset.",
     292.0, 2.1, 340.0, 0.190, 6.0, 0.185, ("aura", "xcode-light")),
]

# ── Gradients ────────────────────────────────────────────────────────────────
# Cut from published gradient palettes (2026-11). A theme carries two hues, so
# each gradient becomes its *deep* end on the surfaces (baseHue, with baseCmul
# set by how saturated the gradient is: pastels sit near 1.0, vivid ones near
# 2.0) and its signature colour as the accent (accentHue/accentC). Stops were
# sampled from the source images and converted to OKLCH; the picks below are
# that reading, adjusted by eye where the most-chromatic stop was not the one
# the gradient is about. Same ramp, same floors as everything above.
#
# Left out on purpose, because on this ramp they land on an existing theme:
# Grape Soda (= Ultraviolet), a violet-to-indigo card (= Ultraviolet/Halcyon),
# and a second Sea Glass.
GRADIENT_THEMES = [
    # "Japanese gradient vol 1", @SolutionB2u
    ("violet-daybreak", "Violet Daybreak", "Indigo night giving way to a pink dawn.",
     279.0, 1.8, 352.0, 0.150, 4.0, 0.170, ("aura", "xcode-light")),
    ("peach-sunrise", "Peach Sunrise", "Magenta ground under a soft peach glow.",
     343.0, 1.7, 40.0, 0.160, 2.0, 0.170, ("aura", "xcode-light")),
    ("sakura-pond", "Sakura Pond", "Cherry-blossom pink over still teal water.",
     180.0, 1.4, 355.0, 0.160, 0.0, 0.150, ("atomone", "github-light")),
    ("lagoon-morning", "Lagoon Morning", "Deep lagoon blue with a shallow aqua edge.",
     243.0, 1.7, 192.0, 0.140, -2.0, 0.160, ("tokyo-night", "github-light")),
    ("sunflower-noon", "Sunflower Noon", "Burnt orange under bright sunflower yellow.",
     44.0, 1.8, 85.0, 0.170, -2.0, 0.170, ("atomone", "xcode-light")),
    ("bamboo-light", "Bamboo Light", "Deep bamboo green lit with young yellow-green.",
     160.0, 1.6, 120.0, 0.150, -3.0, 0.150, ("atomone", "github-light")),
    ("camellia-dusk", "Camellia Dusk", "Crimson dusk with a camellia-pink accent.",
     15.0, 1.8, 350.0, 0.160, 3.0, 0.170, ("aura", "xcode-light")),
    ("orchid-twilight", "Orchid Twilight", "Orchid purple fading into rose.",
     312.0, 2.0, 5.0, 0.170, 5.0, 0.180, ("aura", "xcode-light")),
    ("star-river", "Star River", "Midnight navy with a faint periwinkle stream.",
     272.0, 1.5, 290.0, 0.140, 2.0, 0.150, ("tokyo-night", "github-light")),
    # @heyyashd
    ("glacier-sky", "Glacier Sky", "Cold slate under clear sky blue.",
     245.0, 1.3, 235.0, 0.140, 0.0, 0.150, ("tokyo-night", "github-light")),
    ("candy-bloom", "Candy Bloom", "Lilac surfaces with a candy-pink accent.",
     320.0, 1.4, 355.0, 0.170, 4.0, 0.170, ("aura", "xcode-light")),
    ("champagne-haze", "Champagne Haze", "Warm greige with a pale champagne gold.",
     60.0, 0.5, 70.0, 0.090, 0.0, 0.120, ("atomone", "xcode-light")),
    ("peach-sunset", "Peach Sunset", "Dusky rose under a soft peach.",
     10.0, 0.9, 40.0, 0.120, 2.0, 0.140, ("atomone", "xcode-light")),
    ("blue-hour", "Blue Hour", "Twilight violet with a periwinkle accent.",
     285.0, 1.2, 265.0, 0.130, -2.0, 0.140, ("tokyo-night", "github-light")),
    ("apricot-dream", "Apricot Dream", "Muted clay with a warm apricot accent.",
     30.0, 0.8, 55.0, 0.110, 2.0, 0.130, ("atomone", "xcode-light")),
    ("solar-cream", "Solar Cream", "Olive-cream surfaces, buttery yellow accent.",
     90.0, 0.8, 85.0, 0.120, 0.0, 0.130, ("atomone", "xcode-light")),
    ("acid-lagoon", "Acid Lagoon", "Lagoon green under an acid-lime accent.",
     165.0, 1.5, 128.0, 0.180, -3.0, 0.170, ("atomone", "github-light")),
    # "Gradient Color Palettes", @yahyavision
    ("midnight-bloom", "Midnight Bloom", "Dark violet that blooms into pink.",
     300.0, 1.3, 355.0, 0.170, 5.0, 0.170, ("aura", "xcode-light")),
    ("peacock", "Peacock", "Peacock teal with an iridescent blue accent.",
     175.0, 1.5, 265.0, 0.160, 2.0, 0.160, ("tokyo-night", "github-light")),
    ("electric-dream", "Electric Dream", "Electric violet-blue with a cyan spark.",
     265.0, 2.0, 192.0, 0.150, 0.0, 0.180, ("tokyo-night", "github-light")),
    ("cherry-cola", "Cherry Cola", "Dark cherry with a fizzy coral accent.",
     20.0, 1.4, 30.0, 0.150, 2.0, 0.160, ("aura", "xcode-light")),
    ("rose-gold", "Rose Gold", "Dusty rose surfaces, a gold accent.",
     15.0, 0.9, 50.0, 0.110, 3.0, 0.130, ("atomone", "xcode-light")),
    ("steel-sky", "Steel Sky", "Blue-grey steel with a cool slate accent.",
     255.0, 0.7, 250.0, 0.100, 0.0, 0.120, ("github-dark", "github-light")),
    ("tropical-punch", "Tropical Punch", "Fuchsia ground under a mango-orange accent.",
     330.0, 1.9, 60.0, 0.180, 4.0, 0.180, ("aura", "xcode-light")),
    ("volcanic", "Volcanic", "Basalt red under molten orange.",
     20.0, 1.7, 45.0, 0.190, 0.0, 0.180, ("aura", "xcode-light")),
    ("cotton-candy", "Cotton Candy", "Lilac fluff with a pink accent.",
     300.0, 1.0, 350.0, 0.120, 3.0, 0.140, ("aura", "xcode-light")),
    ("matcha-latte", "Matcha Latte", "Matcha green, soft and milky.",
     125.0, 0.9, 130.0, 0.120, -2.0, 0.130, ("atomone", "github-light")),
    ("deep-ocean", "Deep Ocean", "Abyssal blue with a shallow-water accent.",
     262.0, 1.9, 230.0, 0.150, -2.0, 0.170, ("tokyo-night", "github-light")),
    ("coral-reef", "Coral Reef", "Deep rose reef under living coral.",
     355.0, 1.5, 30.0, 0.170, 3.0, 0.170, ("aura", "xcode-light")),
    ("lilac-haze", "Lilac Haze", "Soft lilac, low glare.",
     290.0, 0.8, 285.0, 0.130, 2.0, 0.140, ("aura", "github-light")),
    ("desert-sand", "Desert Sand", "Terracotta dunes with a sand-gold accent.",
     40.0, 1.2, 70.0, 0.120, -2.0, 0.140, ("atomone", "xcode-light")),
    ("neon-citrus", "Neon Citrus", "Deep teal under a neon-lime accent.",
     195.0, 1.6, 115.0, 0.180, -3.0, 0.180, ("atomone", "github-light")),
    ("sea-glass", "Sea Glass", "Frosted sea-green, calm and matte.",
     185.0, 0.9, 175.0, 0.110, 0.0, 0.130, ("atomone", "github-light")),
    ("watermelon", "Watermelon", "Rind green with a melon-pink accent.",
     150.0, 1.6, 10.0, 0.170, 2.0, 0.170, ("atomone", "xcode-light")),
    ("mango-tango", "Mango Tango", "Red-orange ground, ripe mango accent.",
     15.0, 1.7, 70.0, 0.170, -2.0, 0.170, ("atomone", "xcode-light")),
    ("aurora-night", "Aurora Night", "Night violet with an aurora-green accent.",
     280.0, 1.6, 165.0, 0.140, 0.0, 0.160, ("tokyo-night", "github-light")),
]


# ---------- the base palette (Nexis Default) ----------
# Nexis Default is the one theme with no `colors` of its own: ThemeProvider
# calls clearTheme() for it and globals.css supplies the surfaces, so anything
# put in `nexis-default.ts` would never be applied. Its terminal palette
# therefore lives in globals.css — but it is generated *here*, off the same
# ramp and against the same floors, because the alternative is what was there
# before: the stock Tailwind hexes, i.e. the most-looked-at surface in a
# terminal app wearing an off-the-shelf palette.
#
# Hue 220 and a 0.32 chroma multiplier match the near-neutral cool surfaces
# already in globals.css (hue 214-229, chroma 0.004-0.014), so the black and
# white slots sit on the same grey the app does.
BASE_HUE, BASE_C_MUL, BASE_ANSI_C = 220.0, 0.32, 0.142

# Read off globals.css. The backgrounds are what the floors are checked
# against; the brand coral is the default theme's only signature colour, and
# giving it the cursor makes the caret the one unmistakably Nexis thing on
# screen instead of another shade of foreground.
BASE_BG = {"dark": (0.148, 0.004, 228.8), "light": (1.0, 0.0, 0.0)}
BASE_BRAND = (0.72, 0.15, 35.0)


def build_base():
    out = {}
    failures = []
    for mode, dark in (("dark", True), ("light", False)):
        bg = hex_of(*BASE_BG[mode])
        ansi = build_ansi(dark, BASE_HUE, BASE_C_MUL, 0.0, BASE_ANSI_C)
        p = f"nexis-default/{mode}"
        for i in list(range(1, 7)) + list(range(9, 15)):
            check(f"{p} ansi[{i}]", contrast(ansi[i], bg), 4.0, failures)
        check(f"{p} ansi[7]", contrast(ansi[7], bg), 4.5, failures)
        check(f"{p} ansi[15]", contrast(ansi[15], bg), 7.0, failures)
        check(f"{p} ansi[8] (dim/comment)", contrast(ansi[8], bg), 2.6, failures)
        out[mode] = {
            "bg": bg,
            "ansi": ansi,
            "cursor": hex_of(*BASE_BRAND),
            "selection": rgba(hex_of(*BASE_BRAND), 0.26 if dark else 0.20),
        }
    if failures:
        print("BASE CONTRAST FAILURES:", file=sys.stderr)
        for f in failures:
            print("  " + f, file=sys.stderr)
        sys.exit(1)
    return out


ANSI_VAR_NAMES = [
    "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
    "bright-black", "bright-red", "bright-green", "bright-yellow",
    "bright-blue", "bright-magenta", "bright-cyan", "bright-white",
]


def render_base(base):
    """Print the globals.css block. Not written in place: globals.css is a
    hand-maintained file and a script that rewrites part of it would be one
    bad regex away from eating the rest."""
    print()
    print("globals.css terminal palette - paste these two blocks:")
    print()
    for mode in ("light", "dark"):
        b = base[mode]
        sel = ":root" if mode == "light" else ".dark"
        print(f"  /* {mode} */")
        print(f"  {sel} {{")
        print(f'    --terminal-cursor: {b["cursor"]};')
        print(f'    --terminal-selection: {b["selection"]};')
        for name, hx in zip(ANSI_VAR_NAMES, b["ansi"]):
            print(f"    --terminal-ansi-{name}: {hx};")
        print("  }")
        print()


def build_ansi(dark, base_h, base_c_mul, ansi_shift, ansi_c):
    """The 16 ANSI slots. Shared by the generated themes and by the base
    palette in globals.css, so the default theme's terminal sits on the same
    ramp as the rest of the set rather than on stock library colours."""
    a = ANSI_DARK if dark else ANSI_LIGHT
    ansi = []
    for i in range(16):
        bright = i >= 8
        slot = i % 8
        if slot == 0:
            ansi.append(hex_of(a["brightBlack"] if bright else a["black"],
                               0.016 * base_c_mul, base_h))
        elif slot == 7:
            ansi.append(hex_of(a["brightWhite"] if bright else a["white"],
                               0.014 * base_c_mul, base_h))
        else:
            h = ANSI_HUES[slot] + ansi_shift
            L = a["bright"] if bright else a["norm"]
            C = ansi_c * (1.14 if bright else 1.0)
            ansi.append(hex_of(L, C, h))
    return ansi


def build_variant(dark, base_h, base_c_mul, acc_h, acc_c, ansi_shift, ansi_c):
    ramp = DARK if dark else LIGHT
    def col(key):
        L, C, H = ramp[key]
        h = base_h if H == "base" else (acc_h if H == "accent" else H)
        c = acc_c if C == "acc" else (C * base_c_mul if H == "base" else C)
        return hex_of(L, c, h)

    bg, fg = col("background"), col("foreground")
    prim = col("primary")
    colors = {
        "background": bg,
        "foreground": fg,
        "card": col("card"), "cardForeground": fg,
        "popover": col("popover"), "popoverForeground": fg,
        "primary": prim,
        "primaryForeground": hex_of(0.180 if dark else 0.995, 0.010 * base_c_mul, base_h),
        "secondary": col("secondary"), "secondaryForeground": fg,
        "muted": col("muted"), "mutedForeground": col("mutedFg"),
        "accent": col("accent"), "accentForeground": fg,
        "destructive": col("destructive"),
        "border": rgba(fg, 0.10 if dark else 0.14),
        "input": rgba(fg, 0.14 if dark else 0.18),
        "ring": prim,
        "sidebar": col("sidebar"), "sidebarForeground": fg,
        "sidebarPrimary": prim,
        "sidebarPrimaryForeground": hex_of(0.180 if dark else 0.995, 0.010 * base_c_mul, base_h),
        "sidebarAccent": col("accent"), "sidebarAccentForeground": fg,
        "sidebarBorder": rgba(fg, 0.10 if dark else 0.14),
        "sidebarRing": prim,
        "radius": "0.5rem",
    }

    ansi = build_ansi(dark, base_h, base_c_mul, ansi_shift, ansi_c)
    terminal = {
        "cursor": prim,
        "cursorAccent": bg,
        "selection": rgba(prim, 0.26 if dark else 0.20),
        "ansi": ansi,
    }
    return colors, terminal


def rgba(hx, alpha):
    h = hx.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return f"rgba({r},{g},{b},{alpha:.2f})"


# ---------- emit + verify ----------
def check(label, got, floor, failures):
    if got < floor:
        failures.append(f"{label}: {got:.2f} < {floor}")


def main():
    out = {}
    failures = []
    ids = [t[0] for t in THEMES + GRADIENT_THEMES]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    if dupes:
        print(f"DUPLICATE THEME IDS: {dupes}", file=sys.stderr)
        sys.exit(1)
    for tid, name, desc, bh, bcm, ah, ac, ash, anc, editor in THEMES + GRADIENT_THEMES:
        variants = {}
        for mode, dark in (("dark", True), ("light", False)):
            colors, terminal = build_variant(dark, bh, bcm, ah, ac, ash, anc)
            variants[mode] = {"colors": colors, "terminal": terminal}
            bg, fg = colors["background"], colors["foreground"]
            p = f"{tid}/{mode}"
            check(f"{p} foreground", contrast(fg, bg), 11.0, failures)
            check(f"{p} mutedForeground", contrast(colors["mutedForeground"], bg), 4.5, failures)
            check(f"{p} primary", contrast(colors["primary"], bg), 4.5, failures)
            check(f"{p} primaryFg-on-primary",
                  contrast(colors["primaryForeground"], colors["primary"]), 4.5, failures)
            check(f"{p} destructive", contrast(colors["destructive"], bg), 4.0, failures)
            check(f"{p} fg-on-card", contrast(fg, colors["card"]), 9.0, failures)
            check(f"{p} fg-on-sidebar", contrast(fg, colors["sidebar"]), 10.0, failures)
            check(f"{p} fg-on-muted", contrast(fg, colors["muted"]), 7.0, failures)
            a = terminal["ansi"]
            for i in list(range(1, 7)) + list(range(9, 15)):
                check(f"{p} ansi[{i}]", contrast(a[i], bg), 4.0, failures)
            check(f"{p} ansi[7]", contrast(a[7], bg), 4.5, failures)
            check(f"{p} ansi[15]", contrast(a[15], bg), 7.0, failures)
            check(f"{p} ansi[8] (dim/comment)", contrast(a[8], bg), 2.6, failures)
        out[tid] = {"id": tid, "name": name, "description": desc,
                    "editorTheme": {"dark": editor[0], "light": editor[1]},
                    "variants": variants,
                    "folder": {"dark": variants["dark"]["colors"]["primary"],
                               "light": variants["light"]["colors"]["primary"]}}
    if failures:
        print("CONTRAST FAILURES:", file=sys.stderr)
        for f in failures:
            print("  " + f, file=sys.stderr)
        sys.exit(1)
    return out


# ---------- render to TypeScript ----------
THEMES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                          "..", "src", "modules", "theme", "themes")

TS_HEADER = """// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import type { Theme } from "../types";
"""


def camel(tid):
    parts = tid.split("-")
    return parts[0] + "".join(p.capitalize() for p in parts[1:])


def ts_colors(c, indent):
    pad = " " * indent
    return "\n".join(f'{pad}{k}: "{v}",' for k, v in c.items())


def ts_ansi(ansi, indent):
    pad = " " * indent
    return "\n".join(pad + " ".join(f'"{x}",' for x in ansi[i:i + 4])
                     for i in range(0, 16, 4))


def ts_variant(v, indent):
    pad = " " * indent
    c, t = v["colors"], v["terminal"]
    return (
        f"{pad}colors: {{\n{ts_colors(c, indent + 2)}\n{pad}}},\n"
        f"{pad}terminal: {{\n"
        f'{pad}  cursor: "{t["cursor"]}",\n'
        f'{pad}  cursorAccent: "{t["cursorAccent"]}",\n'
        f'{pad}  selection: "{t["selection"]}",\n'
        f"{pad}  ansi: [\n{ts_ansi(t['ansi'], indent + 4)}\n{pad}  ],\n"
        f"{pad}}},\n"
    )


def render(data):
    for tid, t in data.items():
        body = (
            f"{TS_HEADER}\n"
            f"export const {camel(tid)}: Theme = {{\n"
            f'  id: "{tid}",\n'
            f'  name: "{t["name"]}",\n'
            f'  description: "{t["description"]}",\n'
            f'  editorTheme: {{ dark: "{t["editorTheme"]["dark"]}", '
            f'light: "{t["editorTheme"]["light"]}" }},\n'
            f"  variants: {{\n"
            f"    dark: {{\n{ts_variant(t['variants']['dark'], 6)}    }},\n"
            f"    light: {{\n{ts_variant(t['variants']['light'], 6)}    }},\n"
            f"  }},\n"
            f"}};\n"
        )
        path = os.path.join(THEMES_DIR, f"{tid}.ts")
        # Explicit UTF-8 and LF: the file header is box-drawing, and Python on
        # Windows defaults to the ANSI codepage, which cannot encode it. Left
        # implicit, this script only runs on macOS and Linux.
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(body)
        print(f"wrote {os.path.relpath(path)}")
    print("\nfolderColor.ts entries — paste these if an accent changed:")
    for tid, t in data.items():
        pad = " " * (13 - len(tid))
        print(f'  "{tid}":{pad}{{ dark: "{t["folder"]["dark"]}", '
              f'light: "{t["folder"]["light"]}" }},')


if __name__ == "__main__":
    render(main())
    render_base(build_base())
