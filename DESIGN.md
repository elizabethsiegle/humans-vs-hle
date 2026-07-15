---
name: Humans vs LLMs — The Adult SAT
description: A brutally hard HLE quiz with a playful, neo-brutalist pop-quiz look.
colors:
  primary: "#7c3aed"
  primary-deep: "#8b46f0"
  accent: "#f472b6"
  lime: "#b9f227"
  sun: "#ffd166"
  ink: "#211a3e"
  ink-soft: "#2b2450"
  muted: "#6b7280"
  paper: "#ffffff"
  good: "#16a34a"
  bad: "#e11d48"
  # Body background gradient (sunrise: sun -> coral -> periwinkle)
  bg-sun: "#ffe08a"
  bg-coral: "#ff9aa2"
  bg-periwinkle: "#b8a4ff"
  # State/surface tints
  surface-lilac: "#fbf5ff"
  surface-grape: "#ede9fe"
  surface-pink: "#fce7f3"
  surface-good: "#dcfce7"
  surface-bad: "#ffe4e6"
  # Structure + rank
  line: "#e5e7eb"
  silver: "#cbd5e1"
  # Category palette (Math = lime, CS/AI = sun, Other = line)
  cat-bio: "#f9a8d4"
  cat-chem: "#7dd3fc"
  cat-eng: "#fdba74"
  cat-hum: "#c4b5fd"
  cat-phys: "#5eead4"
typography:
  display:
    fontFamily: "Fredoka, sans-serif"
    fontSize: "clamp(34px, 8vw, 52px)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "normal"
  headline:
    fontFamily: "Fredoka, sans-serif"
    fontSize: "clamp(28px, 6vw, 38px)"
    fontWeight: 600
    lineHeight: 1.1
  title:
    fontFamily: "Fredoka, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.2
  body:
    fontFamily: "Space Grotesk, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.5
  body-sm:
    fontFamily: "Space Grotesk, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "Fredoka, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    letterSpacing: "0.6px"
  caption:
    fontFamily: "Space Grotesk, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.55
  micro:
    fontFamily: "Space Grotesk, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
  mono:
    fontFamily: "SFMono-Regular, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "12px"
  md: "14px"
  lg: "18px"
  pill: "999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "28px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "14px 18px"
  button-primary-hover:
    backgroundColor: "{colors.primary-deep}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "14px 18px"
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
  choice-row:
    backgroundColor: "#fbf5ff"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "11px 14px"
  cat-chip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "7px 12px"
  search-input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "12px 16px"
---

# Design System: Humans vs LLMs — The Adult SAT

## 1. Overview

**Creative North Star: "The Pop-Quiz Arcade"**

This is a brutally hard exam wearing the outfit of a Saturday-morning arcade game. The premise is a joke — you (and the smartest AIs alive) will fail — so the interface refuses to be solemn about it. Thick ink-black outlines, hard offset drop-shadows with zero blur, candy-bright fills, and a sunrise gradient sky give every surface a tactile, sticker-book, press-the-button quality. The tone is playful, cheeky, and self-aware; the design's job is to make crushing difficulty feel like a game you *want* to lose at.

It works because the seriousness lives entirely in the questions, not the chrome. Cards look like they could be peeled off the page. Buttons physically depress when clicked. Emoji bob in the header. Nothing here whispers; the whole thing is grinning at you while it hands you a question no human can answer.

What it explicitly rejects: generic AI slop (gradient text, cream/beige "editorial" backgrounds, glassmorphism, endless identical card grids) and sterile corporate SaaS (navy-and-gray enterprise calm). If a screen could have come from a dashboard template, it's wrong for this project.

**Key Characteristics:**
- Neo-brutalist: heavy borders, hard no-blur shadows, high contrast.
- Candy palette on a warm sunrise gradient, not on flat white.
- Tactile, physical interaction (press-down buttons, lifting cards).
- Two personality fonts — a rounded display and a technical body.
- Loud but legible: the noise never costs readability.

## 2. Colors

A candy-bright palette anchored by a single vivid purple, played against near-black ink and a warm sunrise-gradient backdrop.

### Primary
- **Electric Grape** (#7c3aed): The signature purple. Carries primary buttons, active states, focus rings, links, and the score readout. **Electric Grape Deep** (#8b46f0) is its hover shade.

### Secondary
- **Hot Bubblegum** (#f472b6): The pink accent, used sparingly — most notably the drop-shadow behind the h1 title. Punctuation, not paragraph.

### Tertiary
- **Highlighter Lime** (#b9f227): The "correct / quiz" signal color — category badges, the score counter, the Math category. High-energy affirmation.
- **Warm Sun** (#ffd166): The warning/attention fill — the joke banner, hover states on secondary buttons, medal accents.

### Neutral
- **Ink** (#211a3e): Near-black plum. Every border, every shadow, and all body text. The structural skeleton of the whole system.
- **Ink-soft** (#2b2450): Slightly lifted ink for centered intro/prose that sits directly on the gradient (not on a white card).
- **Muted** (#6b7280): Secondary text — attribution, correct-answer notes, card meta. The floor for readable gray on white; don't go lighter for text.
- **Paper** (#ffffff): Card and surface fills, floating above the gradient background.
- **Line** (#e5e7eb): Hairline dividers (e.g. the dashed rule under card meta).
- **Sunrise Gradient** (`bg-sun` #ffe08a → `bg-coral` #ff9aa2 → `bg-periwinkle` #b8a4ff, 155deg): The fixed body background — sun to coral to periwinkle. Surfaces are white cards laid on this sky.

### Surface tints
Faint fills that signal state on choices and feedback, always paired with an Ink border:
- **surface-lilac** (#fbf5ff) resting choice · **surface-grape** (#ede9fe) selected choice · **surface-pink** (#fce7f3) choice hover.
- **surface-good** (#dcfce7) correct reveal · **surface-bad** (#ffe4e6) incorrect reveal.

### Feedback
- **Go Green** (#16a34a) for correct answers, **Strike Red** (#e11d48) for misses and the unanswered-highlight. **Silver** (#cbd5e1) marks the 2nd-place leaderboard rank (1st = sun, 3rd = cat-eng orange).

### Category palette (browse page)
Eight fixed hues tag question categories so they're scannable at a glance: Math = lime (#b9f227), Biology/Medicine = pink (#f9a8d4), Chemistry = sky (#7dd3fc), Computer Science/AI = sun (#ffd166), Engineering = orange (#fdba74), Humanities = violet (#c4b5fd), Physics = teal (#5eead4), Other = gray (#e5e7eb). Each is a light fill carrying dark ink text and an ink border.

**The Ink-Outline Rule.** Every colored surface is bounded by an Ink (#211a3e) border and casts an Ink shadow. Color never floats borderless; the outline is what makes it read as neo-brutalist rather than flat.

## 3. Typography

**Display Font:** Fredoka (rounded geometric sans)
**Body Font:** Space Grotesk (technical grotesque)
**Mono Font:** SFMono-Regular / system monospace — used only for preformatted content (grid puzzles, code, step-by-step directions) that needs preserved whitespace.

**Character:** A deliberate contrast pairing — Fredoka is round, warm, and toy-like; Space Grotesk is squared-off and technical. The rounded display keeps things friendly and game-like; the grotesque body keeps the dense question text crisp and serious. Two families, two jobs, no muddy near-identical pairing.

### Hierarchy
- **Display** (Fredoka 700, clamp 34–52px, line-height 1.05): The h1 title, with a 3px Hot Bubblegum text-shadow. Reserved for the page's shout.
- **Headline** (Fredoka 600, clamp 28–38px): The results score readout and secondary page headings.
- **Title** (Fredoka 600, 18px): Buttons and section headings (h2/h3).
- **Body** (Space Grotesk 500, 16px, line-height 1.5): Questions, choices, main content. The workhorse. (Question stems currently run a touch larger at 17px and intro copy at 15px.)
- **Body-sm** (Space Grotesk 500, 14px): Denser secondary content — browse-card question text, comparison note.
- **Label** (Fredoka 700, 11–12px, letter-spacing 0.6px, uppercase): Category badges and count chips.
- **Caption** (Space Grotesk 500, 13px, line-height 1.55): Fine print — the home credit line and footer text. Quieter than body, never for primary content.

*Scale note:* the body range still spans 15–17px and labels 11–12px; snap these to the steps above in a future `/impeccable typeset` pass for a tighter ramp.

**The Two-Voice Rule.** Fredoka speaks for the interface (chrome, labels, buttons); Space Grotesk speaks the content (questions, answers, prose). Don't cross the streams — a question set in Fredoka reads as a toy; a button set in Space Grotesk loses its bounce.

## 4. Elevation

Depth is expressed through **hard offset shadows**, never soft blur. Every card, button, and pill casts a solid Ink shadow at a fixed offset with zero blur radius — the signature neo-brutalist "sticker on a page" look. Elevation is not ambient lighting; it's a graphic device.

### Shadow Vocabulary
- **Shadow** (`box-shadow: 5px 5px 0 #211a3e`): Default for cards, primary buttons, and prominent surfaces.
- **Shadow-sm** (`box-shadow: 3px 3px 0 #211a3e`): Smaller elements — chips, the scoreboard, the joke banner, comparison box.

### Named Rules
**The Press-Down Rule.** Interaction moves the shadow, not just the color. Hover lifts an element up-left (translate −1px, −1px) and *grows* the shadow (6px 6px 0); active/press slams it down (translate 5px, 5px) and *removes* the shadow, so buttons feel physically pushed into the page. Motion and elevation are the same gesture.

## 5. Components

### Buttons
- **Shape:** Rounded rectangle (14px radius), full-width in flow, 3px Ink border.
- **Primary:** Electric Grape (#7c3aed) fill, white Fredoka label, 5px 5px 0 Ink shadow.
- **Hover / Active:** Hover shifts to Electric Grape Deep and lifts (bigger shadow); active presses down (shadow collapses to 0). See the Press-Down Rule.
- **Secondary:** Paper fill, Ink text, same border/shadow; hover fills Warm Sun.

### Chips (category filters)
- **Style:** Paper pill, 2px Ink border, 2px 2px 0 Ink shadow, a colored category dot, and a small Ink count badge.
- **State:** Selected chip fills with its own category color and drops the dot; unselected lifts slightly on hover.

### Cards (question / result blocks)
- **Corner Style:** 18px radius.
- **Background:** Paper, floating on the sunrise gradient.
- **Shadow Strategy:** Default 5px Ink shadow (see Elevation).
- **Border:** 3px Ink on all four sides (the Ink-Outline Rule). On browse-page question cards, the colored **category badge** carries category identity — not a colored edge stripe.
- **Internal Padding:** 20px.

### Inputs (search / nickname)
- **Style:** Paper fill, 3px Ink border. Search is a full pill (999px); nickname/textarea use 12px radius.
- **Focus:** A hard Electric Grape offset shadow (4px 4px 0 #7c3aed) replaces the default outline.

### Answer choices
- **Style:** Tappable pill rows, 2px Ink border, faint lilac fill (#fbf5ff), 12px radius.
- **State:** Hover warms to pink (#fce7f3) and nudges right; selected fills lilac (#ede9fe) with an inset 3px Grape ring. After answering, the correct row goes green, a wrong pick goes red.

### Scoreboard (signature)
Two Fredoka pills side by side — a green "Score" and a red "Misses / 5" — framing the survival stakes at the top of the quiz.

## 6. Do's and Don'ts

### Do:
- **Do** outline every colored surface with a 3px (or 2px on small elements) Ink (#211a3e) border and cast a hard, zero-blur Ink shadow.
- **Do** make interaction physical: lift on hover, press down on click (the Press-Down Rule).
- **Do** keep Fredoka for chrome/labels and Space Grotesk for content (the Two-Voice Rule).
- **Do** float white cards on the sunrise gradient; let the background sky show through the layout.
- **Do** lean into the joke — cheeky, self-aware copy is part of the design, not decoration on top of it.
- **Do** keep body text readable and every control keyboard-operable, however loud the surface gets.

### Don't:
- **Don't** ship generic AI slop: no gradient text (`background-clip: text`), no cream/beige/"editorial" backgrounds, no glassmorphism, no endless identical card grids.
- **Don't** drift toward sterile corporate SaaS — navy-and-gray enterprise calm is the opposite of this project.
- **Don't** use soft, blurred, ambient shadows. Shadows here are hard, offset, and graphic.
- **Don't** use colored side-stripe borders — `border-left`/`border-right` greater than 1px as an accent — on cards, list items, or callouts. The category badge carries identity; the frame stays all-Ink.
- **Don't** set questions or answers in Fredoka, or buttons/labels in Space Grotesk.
- **Don't** let the playfulness drop body-text contrast below readable; loud is fine, illegible is not.
