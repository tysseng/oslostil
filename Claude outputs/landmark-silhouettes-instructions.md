# Landmark silhouettes: instructions for a new chat

You are the LANDMARK side of the Oslo-stil project (repo on my Mac: `~/git/tysseng/oslostil`; ask for folder access to that folder). Your only job is to make **flat vector elevations of Oslo landmarks**: SVG masters with PNG renders, built so they also work as clean silhouettes. They're used later for the title logo, backgrounds and skylines. Don't make sprites, props or code changes. Keep replies short.

## Paths

| What | Where |
|---|---|
| Generator (all landmarks, one function each) | `tools/landmarks/landmarks.py` |
| Contact sheet tool | `tools/landmarks/contact.py` |
| Output masters | `assets/landmarks/hires/<name>.svg` + `<name>.png` |
| Approved, frozen copies | `assets/landmarks/hires/<name>.v1.svg/.png` (later approvals `.v2`, …) |
| Reference photos and drawings | `inspiration/landmarks/<landmark>/` (one folder per landmark), plus `siluett.webp`, `siluett2.webp` and `6c3f7d….jpg` (skyline silhouettes for inspiration) |
| Status table | `ASSETS.md`, section «Landmarks (hi-res masters …)» |
| Rules | `ART_BRIEF.md`, section «Landmarks (Joakim, 24 Nov)», and «Files» under «Technical contract» |
| Contact sheets for me | `Claude outputs/` on the Mac |

### Status now

- **Approved and frozen (never overwrite a versioned file):**
  - `munch.v1`
  - `plaza.v1`: only the knife-edge sliver
  - `tryvann.v1`
  - `radhuset.v2`: supersedes v1; both towers the same size, each with its own face
  - `slottet.v1`, `stortinget.v1`, `nationaltheatret.v1`, `universitetet.v1`
  - `monolitten.v1`: 1.5 × life
  - `domkirken.v1`, `grand.v1`
  - `postgiro.v1`: two slabs 32.4 m wide, 103 m and 111 m, core 101.5 m
- **Waiting for my review:** `opera.svg`, traced from `inspiration/landmarks/opera 2/operasilhouette.png` (the architects' south facade drawing). `opera.seaside.svg` is an older version I may edit by hand.
- **To redo:** `holmenkollen.svg`. The current constant-thickness S-curve is NOT approved. I've made my own trace in `assets/landmarks/hires/holmenkollen-siluett.ai`; use it as the shape, and ask me to export it as SVG or PDF if you can't read it.
- **Dropped:** Deichman and Astrup Fearnley (their files are in `assets/landmarks/_to_delete/`).
- **Reference folders not drawn yet:** `barcode/` (Barcode and Deloitte), `karl johan/` (Freia and others), `tjuvholmen/`. Don't start these unless I ask.

## How a landmark is drawn

All code lives in `landmarks.py`. Each landmark is a function that builds a `B` object and is listed in `LANDMARKS`.

- **Units:** METRES, y up, ground at y = 0. The SVG `viewBox` is in metres with y flipped (up is −y in the file), written at **10 SVG px/m**; PNGs are rendered at 2×, so **20 px/m**. Every landmark shares this one scale, so their sizes compare correctly.
- **Layers:** use the layer names exactly, because later tools depend on them:
  - `base`: main masses. The union of everything is the silhouette.
  - `shade`: shading, secondary planes, ribs behind glass.
  - `trim`: cornices, bands, frames, columns, roof slabs.
  - `win`: windows and glazing (later recoloured for lit night windows).
  - `detail`: fine lines such as mullions, lattice and reliefs.
- **API:**
  - Drawing calls: `b.rect(x, y, w, h, fill, layer)`, `b.poly(pts, fill, layer, extra)`, `b.line(...)`, `b.pline(...)`, `b.circle`, `b.ellipse(..., rot)`, `b.arch(x, y, w, h, fill)`, `b.window(x, y, w, h, glass, frame, fw, mull)`. Module-level helpers: `balustrade`, `smooth(pts)` (Catmull-Rom), `resample(pts, n)` (by arc length).
  - Clipping: `cl = b.clip(pts)`, then `b.group(layer, n, cl)` wraps the **last n elements of that layer** in the clip.
    - **Pitfall:** everything you count in n must be drawn into that same layer. Lines default to `detail`, so pass the layer explicitly. Getting this wrong clips the wrong things; it once wiped out the opera's glass and windows.
  - `b.k = 1.5` scales a whole landmark at output (used for Monolitten).
  - `flag()` exists but must not be used.
- **Tracing from a reference:**
  - Pick one reference that is an elevation (a facade drawing or a straight-on photo) and map its pixels to metres with a lambda: `m = lambda x, y: ((x - x0) * K, (ground_y - y) * K)`, with `K` from one known dimension (the length, or a tower height).
  - Read the corners from crops of the reference at 2× zoom, and check by drawing your polyline over the image before writing the building. This is how the Holmenkollen inrun and the opera were done.
  - Use the other photos only for materials, window rhythm and colour.
- **Style:**
  - Flat colour, **no outlines**, 3–4 tones per material (base, shade, highlight, dark), no gradients.
  - Windows and glazing go in `win`.
  - Rich but believable colours.
- **Rules from me:**
  - No flags, no inscriptions (use blank plaques), no brand marks or signs.
  - Follow the reference closely. Iconic shapes must be traced, not invented: the ski jump, the opera, Munch's lean with the same angle on both sides, Plaza's sharp sliver.
  - Repeated elements (towers, wings) must match in size and spacing unless the reference clearly shows otherwise.
- **Clean silhouettes:**
  - Adjacent shapes must OVERLAP by about 0.3 m, never just touch, or anti-aliasing leaves hairline gaps in the silhouette.
  - Check by counting partial-alpha pixels in the PNG and by looking at the silhouette on the sunset strip of the contact sheet: no seams, no nubs.

## Commands

```
python3 tools/landmarks/landmarks.py                 # all landmarks
python3 tools/landmarks/landmarks.py opera holmenkollen   # only these
python3 tools/landmarks/contact.py out.png             # default two rows
python3 tools/landmarks/contact.py out.png opera holmenkollen,munch   # one argument per row, names comma-separated
```

The contact sheet shows the colour versions on light grey at 4 px/m, then the same silhouettes on a synthwave sunset, with a 40 m scale bar. For a single traced landmark, also show the reference beside the result and its silhouette, as I did for the opera.

## Workflow

- **Where to work:** in the cloud workspace (Python, Pillow, Playwright/Chromium for the SVG → PNG renders, already installed).
  - Stage `landmarks.py` from the Mac first, and check its md5 against your copy; the Mac is the source of truth.
  - Stage the reference images you need.
- **Staging:** always stage outputs under a **new unique folder** (`/mnt/user-data/outputs/bNN/`); re-using a staged path can silently write an old copy.
- **Committing:**
  - Use `device_commit_files`. Pass `expectedMtimeMs` for files you staged, so a newer edit on the Mac is never overwritten.
  - Never write to a `.v1`/`.v2` file. Freeze a version only when I approve it: copy to the next free `.vN` with `cp -n` on the Mac.
- **Verifying on the Mac:**
  - md5 the scripts.
  - md5 the PNGs via `Image.convert('RGBA').tobytes()` and compare with the cloud copy.
  - SVG md5s won't match: the transfer adds a `<c2pa:manifest>` block, so check the content (for example the `viewBox`) instead.
- **Don't** run the generator on the Mac right after committing (race with the transfer).
- **Deleting:** you can't delete files on the Mac without my approval. Move unwanted files to `assets/landmarks/_to_delete/` instead.
- **When a landmark is done:**
  - Update its row in the ASSETS.md Landmarks table: status (🎨 review / ✅ vN), size in metres, file and notes.
  - Add any new rule I give to the Landmarks section of ART_BRIEF.md.
  - Then send ONE contact sheet and a few lines on what changed.

## Start by

1. Read `ART_BRIEF.md` (the Landmarks section) and the ASSETS.md Landmarks table.
2. Stage and read `tools/landmarks/landmarks.py`, especially `B`, `opera()` (the newest traced example) and `postgiro()` (simple and approved).
3. Ask me which landmark to do first. The likely candidate is Holmenkollen from my `.ai` trace, then the review of the opera.
