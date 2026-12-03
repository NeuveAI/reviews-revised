# We have to talk about code reviews

Slides for Vinicius Dallacqua's talk at sthlm.js: agents write code faster than anyone can read it, why the pull request no longer fits, and what code review becomes.

Live at **https://neuveai.github.io/reviews-revised/**

## Presenting

Open the site in the window that goes on the projector, then press **S** to open the presenter view in a second window. The presenter view shows the current slide with its click count, the next slide and a timer. Either window drives the other.

| Key | Does |
| --- | --- |
| → Space Enter | Next click or slide |
| ← | Back |
| F | Full screen (from the presenter view, it goes to the audience window) |
| S | Open the presenter view |
| B | Blank the screen |
| Home / End | First / last slide |

On a phone or tablet, swipe or tap the right side to go forward, the left side to go back. Each slide has its own address (`#12`, or `#12.2` for its second click), so a link can open on any slide.

## How it is built

The deck was made in Claude's Slides. `tools/build.py` turns an export of it (`project/deck.json`, `project/deck.css`, one HTML file per slide, and its pictures and clips) into this static site. Speaker notes stay in the deck and are left out of the site. `src/player.js` is the whole player: it plays a slide's clip only while that slide is up, and keeps the presenter view in step with the audience over a `BroadcastChannel`.

```
python3 tools/build.py <deck-export> docs
```

The published site lives in `docs/`, which GitHub Pages serves.
