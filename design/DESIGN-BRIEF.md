> **Superseded.** This was an earlier design direction. The product design is now the main flow and three tabs described in [`IDEA.md`](../IDEA.md) (section 2). Don't build new work from this brief.

# VoiceForge — UI design brief

VoiceForge is a voice-driven **merch design studio**: you say what merch you want (T-shirts, hoodies, stickers, tote bags, mugs, caps, phone cases, posters) and it designs it, as single products or as a coordinated drop. 3D printing (keychains, pins, figurines, phone stands) is the second pillar.

## Principle
Restraint. Put the merch on screen, a few clear controls beside it, and stop. No dashboard clutter: no tiny uppercase code-style labels, status tags, chips, numbered strips or borders on everything.

## The reference screen
`preview/Main.html` is the Home screen in this look. The other screens reuse its top bar, panels, voice bar, fonts, colours and button styles.

## Tokens
- Ground `#f3f3f1`; panels `#ffffff`; stage / mockup backdrop `#e9e9e6`; hairline `1px solid #dededa`.
- Ink `#121314`; secondary text `#5a5d63` (never lighter).
- ONE accent `#f04e23`, used only for: the mic button, a selected object's outline, and one "needs attention" label per screen at most. Primary buttons are ink (`#121314`) with white text. Secondary buttons are white with the hairline border.
- OK state `#2f9e62` only as a small dot next to plain text.
- Radii: controls 10px; cards and mockup tiles 12–14px. No shadows, no gradients.
- Fonts: headings `'Bricolage Grotesque'` 600/700; everything else `'IBM Plex Sans'` 400/500/600; `'IBM Plex Mono'` ONLY for actual measurements and file sizes (e.g. `300 × 400 mm`, `0.20 mm`). Fonts are loaded from Google Fonts in each preview page.
- Sizes: body 15px; minimum 13px anywhere; panel titles 15px/600; a screen title 24–32px; Home's hero 48px. Line-height 1.5 body, 1.05–1.2 headings.
- Spacing: 4/8/12/16/20/24/32/48. Panels pad 20px. Stage pads 32–48px.

## Layout
Top bar (60px, white): wordmark `VoiceForge`, then the tabs — **Merch Studio**, **Collections**, **Brand Kit**, **3D Print**, **Venue** (beta) — then on the right `Voice connected` (small dot + text) and a `Settings` button. Active tab: ink text, weight 600, 2px ink underline. Nothing else in the top bar.
Middle: left panel 240px (white) · stage (ground colour, flexible) · right panel 300px (white). Columns stack when narrow (flex-wrap).
Voice dock (bottom, white): 48px round mic button (accent), one text input with the transcript, and ONE short plain-text status on the right (e.g. `Listening…`, `Making it · step 2 of 4`, `Waiting for your OK`). When the plan needs approval, add two buttons: `Apply` (ink) and `Cancel` (white). No chips, no step lists in the dock.

## Hard limits (these are what stop it looking sloppy)
1. NO uppercase letter-spaced labels. NO monospace labels. Labels are sentence case in IBM Plex Sans.
2. NO tags, badges, pills, numbered prefixes (`01 /`), metadata strips, or corner annotations on mockups. At most ONE state label per screen where something truly needs attention.
3. The merch is the focal point: the main mockup is large (at least 420px on its long side on a studio screen), drawn carefully in inline SVG, sitting on the plain `#e9e9e6` stage with nothing on top of it except, where relevant, a thin dashed print-area outline.
4. Left panel: one title and at most 9 rows. Right panel: at most 3 sections, each with a title and at most 5 controls. If you want more, cut instead.
5. Dividers only between the three columns and the top/bottom bars. Inside a panel separate groups with 24px of space, not lines. No box inside a box.
6. Helper text: at most one short line per section. No paragraphs of explanation. No footnotes.
7. One primary (ink) button per screen. Everything else is secondary or plain.
8. Real controls (`<button>`, `<input>` + `<label>`, `<select>`), 40–48px tall. Segmented choices are a row of buttons where the selected one is ink with white text.
9. No emoji, no invented prices, sales, print times or costs (use `[unit cost]` or `from slicer` if a field needs a value), no lorem ipsum.
10. Contrast ≥ 4.5:1 for all text.

## Content
Home offers six broad starting points, not a fixed product list: Clothing, Bags and accessories, Stickers and prints, Home and drinkware, 3D printed, Something else.
The running example is the drop **Tokyo Jazz Festival — Drop 01**. Its graphic: an orange-red (`#f04e23`) disc above the words TOKYO JAZZ set bold and tight in off-white (`#f3f3f1`) on black garments, or in ink on light products. Draw it properly at mockup size: the disc, the two-line wordmark, a small date line.
Products: T-shirt, Hoodie, Sticker, Tote bag, Mug, Cap, Phone case, Poster. Print areas: Front, Back, Left chest, Sleeve. Garment colours: Black, White, Sand, Navy.
2D exports: PNG, SVG, PDF. 3D print: materials PLA, PETG, ABS, TPU, Resin; exports STL, 3MF.

## Dark mode (every screen has a dark twin: `preview/<Name>Dark.html`)
Same layout, same content, same sizes — only colours change. In the product it is switched in Settings; in the preview pages the top-right Settings button is relabelled Dark mode / Light mode and does the switching.
| Role | Light | Dark |
|---|---|---|
| Ground (page, inputs, selected row) | `#f3f3f1` | `#121314` |
| Panels and bars | `#ffffff` | `#1a1b1d` |
| Stage / mockup backdrop | `#e9e9e6` | `#2a2c30` |
| Hairline | `#dededa` | `#303236` |
| Text | `#121314` | `#f3f3f1` |
| Secondary text | `#5a5d63` | `#a9adb4` |
| Primary button | ink `#121314`, white text | `#f3f3f1`, text `#121314` |
| Secondary button | white, hairline border | `#1a1b1d`, hairline `#303236`, text `#f3f3f1` |
| Accent as a fill (mic) | `#f04e23`, white icon | unchanged |
| Accent as text or outline | `#f04e23` | `#ff7a52` |
| OK dot | `#2f9e62` | `#4cc38a` |
Rules: (1) the merch artwork itself does NOT change — a black T-shirt stays black, the graphic keeps its colours, product colours (tote, mug, sand, navy) stay. Only the interface around it flips. (2) Dark garments on the dark stage get a thin `#55585e` outline so their shape stays visible. (3) Interface icons and outlines that were ink become `#f3f3f1`; secondary ones `#a9adb4`. (4) Brand Kit colour swatches show the brand's real colours unchanged; give any swatch close to the panel colour a hairline border. (5) Contrast ≥ 4.5:1 for all text.

## Venue (beta)
A fifth tab, **Venue** with a small plain "Beta" label after it (12px, secondary colour, no pill), now follows 3D Print in the top bar of every screen. Venue is meant to show a quick 3D design of the event venue (in the preview it is a drawing, not a live 3D scene) with the drop's branding and merch in place, and what the view looks like from spots inside it. Running example: the Tokyo Jazz Festival venue — a main stage with a backdrop banner carrying the logo, speaker stacks and a lighting truss, a standing crowd area, a merch booth with the black tees and totes hanging on its back wall, and an entrance arch with a banner.
