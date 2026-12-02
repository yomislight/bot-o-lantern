# Run 1 diagnosis (commit c783853): peach shell, dead visor

Method and limits. I could not run `git diff` or the page (no shell). I compared the current `public/robot.js` with the pre-Kiro build (`試做/robot.js` in the owner's pre-Kiro project folder, outside this repository, same engine, `studio` preset) and computed the light colours by hand. I have not seen the owner's screenshots; the symptoms are taken from the task description. Numbers below are linear-RGB, which is what the shader multiplies.

## Symptom 1: the white shell looks washed peach/orange

The shell texture is near white, so its colour on screen is the colour of the light it receives. Run 1 gave it almost no white light.

| Source | Pre-Kiro `studio` | Run 1 `pumpkin` (robot.js lines 91–97) |
|---|---|---|
| Key (DirectionalLight) | `#fff6ec` ×2.2, linear ≈ (1.0, 0.92, 0.84) | `#ff8a2e` ×2.5, linear ≈ (1.0, 0.25, 0.03). R:G:B ≈ 37:9:1, so the key is red-orange, not warm white |
| Rim | `#8fb6ff` ×2.6 | `#7d3cff` ×3.4, linear ≈ (0.21, 0.05, 1.0). Stronger than the key |
| Environment (reflections and ambient diffuse) | white 6×6 box ×2.4 (area×k ≈ 86), warm white ≈ 16, blue-white ≈ 22, back ≈ 6, white fill ≈ 2 | peach 6×6 box `#ffd2a8` ×1.7 (≈ 61, linear B only 0.39), orange strip ≈ 29, purple strip ≈ 29, purple back ≈ 8, pale fill ≈ 2 |
| Neutral-white share of environment energy | ≈ 70 % | ≈ 2 % |
| Hemisphere | `#3a4a66` ×0.35 | `#6a3fb8` ×0.5 |
| Exposure | 1.0 | 1.08 |

Why it reads peach: the key and the biggest environment box both push R up and B down, the purple pieces add a magenta cast in the shadows, and nothing neutral is left to anchor "white". Neutral tone mapping (renderer, line 65) keeps hue, so it does not rescue the colour. Shell material values did not change in run 1 (`M.tr`: roughness 0.34, metalness 0.12, envMapIntensity 1, set at lines 291–297), so they are not the cause.

Two smaller contributors, both CSS or additive layers on top of the shell:
- `.veil::before` in `style.css` adds `rgba(244,227,176,.12)` with `mix-blend-mode: screen` over the whole upper-left. That is a flat peach lift on the face and shoulder.
- `fogLayers` (3 planes, opacity up to 0.5, lines 180–190) sit at y 0.05–0.31, so they only affect the feet.

### Fix (lighting, no GLB change)

Principle: white light carries the albedo; orange and purple only come from grazing edge light.

1. `pumpkin.env`: make the top box neutral warm white (`#fff4e6`, k ≈ 2.2). Narrow the orange and purple strips (width 0.8 instead of 1.4–1.6) and keep their k, so they appear as coloured edge reflections, not as the dominant fill.
2. `pumpkin.key`: `['#ffd9b0', 2.2, 6]`, which is warm white with only a mild orange tilt (linear ≈ (1.0, 0.69, 0.43)). Let the orange identity come from the pool of light on the floor, the strip reflections, and the eye.
3. `pumpkin.rim`: keep `#7d3cff`, reduce to ≈ 2.0 (below the key).
4. `pumpkin.hemi`: `['#8a7ab8', '#0a0612', 0.3]`.
5. `exposure`: 1.0.
6. `.veil::before`: lower the moonlight beam alpha from 0.12 to about 0.05, or move it into WebGL.
7. Acceptance check (can be scripted with `renderer.domElement` readPixels or a screenshot): in the chest area at hero framing, mean sRGB colour has luminance ≥ 170 and (R − B) ≤ 30.

## Symptom 2: the visor is flat black, no toxic-green glow

Cause, from the pipeline scripts (GLB not parsed, see codebase.md section 7):

1. The visor is not a mesh. It is the dark oval baked into the TRELLIS texture of `faceplate_shell` (see `tools/asset-pipeline/reference/主視覺.webp`, a large black oval on a white helmet). The `visor` sphere from `build_bt4.py` was a child of the old faceplate, which `split_trellis.py` drops (its `KEEP` list only keeps `mod0..mod3`, frame, cores, joints). So `M.visor`, with `emissive: GREEN`, has no mesh to apply to.
2. The only green hardware in the head is `mod0` (`m0_lens` material `lens`, three `accent` rings, ten iris blades). It sits at roughly z 0.04–0.05 inside the head, behind the opaque `faceplate_shell`. `M.tr` is fully opaque at `cur.x = 0`, so none of it is visible in the hero or module-01 shots. Its emissive levels (story base 0.2, up to ≈ 1.2 when selected) are also low for Neutral tone mapping.
3. `M.tr` has no emissive map, so the texture's black oval cannot glow. It also reflects only a dim environment because run 1 removed the big white softbox that gave the glossy black a highlight (the visor looked glassy in the pre-Kiro build).
4. Run 1 changed `M.lens` and `M.visor` to emissive green. That is correct in intent but acts on geometry that is hidden or absent.

### Fix

Add an emissive eye overlay as a child of `faceplate_shell` (so it follows teardown order 0), sized from `new Box3().setFromObject(byName('faceplate_shell'))`:
- A slightly curved or flat ellipse mesh placed at the bbox front (max z) plus about 2 mm, covering the baked oval (about 55–60 % of bbox width, 60 % of height; calibrate against a screenshot).
- `MeshBasicMaterial`, `toneMapped: false`, additive, with a canvas texture holding the carved glow shape (see requirements F2). Toxic green `#8cff3a`; brightness driven in `tick()`.
- Keep the eye visible under X-ray (it is not in `FADE` or `SHELLS`).
- Measure first: if `mod0` is off-centre relative to the TRELLIS head (codebase.md section 7), do not use `modPos[0]` for the eye position.

Acceptance check: in the hero framing, pixels inside the visor ellipse have G > R + 60 and G > B + 60 at peak brightness, and the area of strongly green pixels stays below about 3 % of the canvas (small-area glow rule in product.md).
