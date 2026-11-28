# WORDPLAY M6: the graphic assets still needed

One list for the image model. Everything already in the app is cut from the three approved mockups. These are the pieces the mockups do not contain.

## Shared rules for every image

- **Style.** The same as the approved mockups: soft painterly illustration with warm afternoon light and the Mediterranean and European palette (olive, cream, terracotta, gold). Margo matches the reference: curly brown hair, a red headscarf, a cream blouse.
- **No text in the image:** no letters, numbers, buttons, icons, page dots, frames or cards. Everything written is added by the app.
- **Format:** JPG, quality 85, sRGB.
- **Size:** the sizes below are in pixels (width × height).
- **Empty areas:** where a line says "keep empty", that part of the image stays clear, with no faces or important objects, because the app places text there.

## A. Clean backgrounds (replace the current cutouts)

| # | File | Size | Content | Keep empty |
|---|------|------|---------|------------|
| A1 | `hero-home.jpg` | 1290×768 | Margo on the Tuscan terrace, as in the home mockup | The top ~22% (title) and the right third (her note) |
| A2 | `map-world.jpg` | 1290×1536 | The valley map without pins, labels or a greeting card. It shows four areas: a TV/film district at the top right, a café street in the middle left, an office building in the middle right, and a harbour or balcony at the bottom center. | The top ~15% |
| A3 | `hero-practice.jpg` | 1290×644 | Margo at the Paris café, as in the practice mockup | The top ~25% at the center, and the area between her head and the Eiffel Tower (the speech bubble) |

## B. Chapter illustrations (17)

- **Size:** 900×900 each, as a square scene with no frame.
- **File name:** `ch-<id>.jpg`, for example `ch-c1.jpg`.
- **What the app uses:** the center of each image appears on the map card, on the session's intro card and as the background of the "Listen and Understand" game, so the main subject should be in the center.

| id | Chapter | Scene |
|----|---------|-------|
| c1 | At the Office | A bright office with a window to the city, a desk, coffee and a laptop |
| c2 | Life Outside | A market or neighborhood street on a weekend |
| c3 | Negotiation | Two chairs facing each other across a meeting table, with papers and a pen |
| c4 | TV Slang | A living-room couch in front of a screen glowing at night |
| c5 | On the Road | An airport or train platform with a suitcase |
| c6 | Feelings & Relationships | Two cups on a balcony at sunset |
| c7 | Money & Business | A small shop or bakery with an open sign and a counter |
| c8 | Phone, Email & Zoom | A home desk with a laptop on a video call (blank screen), and a phone |
| c9 | Health & Fitness | A running path by the sea in the morning |
| c10 | Connecting Phrases | A small bridge over a stream in a village |
| c11 | Meetings & Presentations | A meeting room with a board (blank) and chairs |
| c12 | Feedback & Management | A quiet office corner with two chairs and a notebook |
| c13 | Small Talk | A morning coffee line, or a café counter |
| c14 | Restaurants & Food | A restaurant table with plates and wine |
| c15 | Reactions & Opinions | A newspaper and a cup on a café table |
| c16 | Crime & Suspense | A city alley at night under a streetlight, in a non-threatening mood |
| c17 | Comedy & Relationships | A rooftop at an evening party with a string of lights |

## C. Character portraits (6)

- **Size:** 600×600 each, head and shoulders, on a soft plain background.
- **File name:** `who-<name>.jpg`.
- **Use:** they appear next to the sentence in the round and in the "Complete the Conversation" game.
- **People:**
  - Sam: a man in his 30s, office worker
  - Mia: a young woman, café owner
  - Ava: a woman in her 40s, manager
  - Leo: a man, a friend from the neighborhood
  - Noa: a young woman, a traveler
  - Ben: an older man, a shopkeeper

## D. Margo: 5 expressions

- **Size:** 600×600 each, head and shoulders, on a transparent or cream background.
- **File names and expressions:**
  - `margo-smile.jpg`: smiling (the default)
  - `margo-proud.jpg`: proud, for a correct answer or the end of a round
  - `margo-think.jpg`: thinking, for "think first"
  - `margo-wink.jpg`: winking, for a discovery
  - `margo-calm.jpg`: calm and encouraging, after a mistake

## E. Objects for the journal (12)

- **Size:** 400×400 each, a single painted object on a cream paper background (#F3EADB).
- **File name:** `obj-<kind>.jpg`.
- **Kinds:** key, ticket, pen, clapper, letter, coin, phone, medal, mug, sign, quote marks, lens.

## F. Optional

- `end-sunset.jpg`, 1290×768: the end-of-round screen, the terrace at sunset.
- `splash.jpg`, 1290×2796: a loading screen.
- Neither is required for launch.

## Order of priority

1. **A** (clean backgrounds): the biggest visual improvement.
2. **B** (chapter illustrations).
3. **C and D** (characters and Margo).
4. **E and F**.

Once the files arrive, I'll add them and wire them in, without changing any code beyond the image paths.
