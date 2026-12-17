# Cheevo Studio (Tracker edition) — User Guide

*Guide for version 1.25.9. The guide is updated with every release; the copy in your app folder (`docs/USER_GUIDE.md`) matches the version you have installed.*

Cheevo Studio tracks your RetroAchievements progress while you play and turns it into stream graphics: unlock alerts and overlays. This is the **tracker-only edition**: it has the Setup, Themes, Alerts, Overlays, Focus and Media tabs, with no Twitch, chat or chatbot features. Everything runs on your own PC and shows up in OBS (or Streamlabs, Meld, or any app with a **Browser Source**).

---

## Contents

1. [Getting started](#getting-started)
2. [How the app is laid out](#how-the-app-is-laid-out)
3. [Setup tab](#setup-tab)
4. [Themes tab](#themes-tab)
5. [Alerts tab — achievement alerts](#alerts-tab--achievement-alerts)
6. [Overlays tab](#overlays-tab)
7. [Focus tab](#focus-tab)
8. [Media tab](#media-tab)
9. [Adding everything to OBS](#adding-everything-to-obs)
10. [Updates and your files](#updates-and-your-files)
11. [Troubleshooting](#troubleshooting)
12. [What's new](#whats-new)

---

## Getting started

1. **Install Node.js 18 or newer** from https://nodejs.org. Nothing else is needed.
2. **Start the app.** Double-click `start.bat` on Windows (or run `./start.sh` on macOS/Linux). It runs in the background and opens your browser at **http://localhost:4747**.
3. **Connect RetroAchievements.** On the **Setup** tab, enter your RetroAchievements username and your **Web API key** (retroachievements.org → Settings → Keys), then press **Save & start**.
4. **Pick a look.** On the **Themes** tab, press ▶ on any theme to preview it, then apply it.
5. **Add overlays to OBS.** Each overlay has a URL (shown in the app). In OBS: **Sources → + → Browser**, paste the URL and use the size the app suggests. See [Adding everything to OBS](#adding-everything-to-obs).

To stop the app, press **Stop Cheevo Studio** on the Setup tab.

> **Tip:** Settings save as you change them, and open overlays update live — you don't need to refresh OBS. The exception is right after an app update: if an overlay doesn't show a new feature, right-click it in OBS and choose **Refresh**.

---

## How the app is laid out

The tabs along the top, left to right:

| Tab | What it's for |
|---|---|
| **Setup** | Your RetroAchievements account, what's being tracked, game images, updates, stream labels |
| **Themes** | One-click looks for every alert and overlay |
| **Alerts** | Design the achievement unlock / beaten / mastery alerts |
| **Overlays** | Style the data overlays (recent unlocks, achievement list, progress…) |
| **Focus** | Choose the "current target" achievement |
| **Media** | Your uploaded videos, images and sounds, and the ffmpeg installer |

The dot at the top right shows whether tracking is running and which game it's tracking.

---

## Setup tab

- **RetroAchievements account** — username and Web API key. *Save & start* begins tracking.
- **Now tracking** — the game you're playing, picked up automatically from RetroAchievements. Bonus, specialty and exclusive sets are tracked alongside the main set, each with its own progress and mastery alert.
- **Game images** — images come from RetroAchievements by default. If you use **LaunchBox**, point the app at your LaunchBox folder to use your own box art, 3D boxes, clear logos, carts, fanart and screenshots instead.
- **Updates** — check for and install new versions (see [Updates](#updates-and-your-files)).
- **Stream labels** — text files (current game, points, progress…) that OBS *Text* sources can read.

---

## Themes tab

Each theme restyles **every alert type and every overlay** at once: colours, fonts, panel pattern, frame, particles, sounds and wording. Filter by era (8-bit, 16-bit, 3D & Y2K, Arcade, Computers, Handheld, Moods) and press ▶ to see and hear a theme before applying it.

When you apply a theme you choose whether its alert styles **replace** yours, are **added** next to yours, or your alerts are **kept**. Applying a theme also becomes the [All overlays](#all-overlays) look.

All themes are original designs — no real game characters, logos or music.

> **Tip:** Before trying a new theme, press **Export** on the Alerts tab to save your current alert styles, so it's easy to go back.

---

## Alerts tab — achievement alerts

This is where you design what pops up when you unlock an achievement, beat a game, master a set, or unlock several at once.

### Styles and rules

The list on the left holds your **alert styles**. Each one has a **rule** (which unlocks it's for). When something happens, the **first enabled style whose rule matches** is used, top to bottom. Rules can match:

- the kind: achievement, game beaten, mastery, or a batch (several at once)
- a points range (e.g. 25+ points)
- unlock rate (unlocked by at most a certain % of players)
- achievement type (progression, missable, win condition)
- core or bonus set

Styles are grouped by what they're for (unlock, beaten, mastery, batch); within a group the first match wins. Use **▲ / ▼** to change a style's priority, and **Duplicate** to copy a style (same look and animation) before changing its rule.

### Designing a style

- **Layout, colours, gradients, fonts, text** — text can use tokens such as `{title}`, `{points}`, `{game}`, `{unlockRate}` and `{percent}` (the full list is shown next to the text fields).
- **Animations** — 14 entrances and 11 exits, including **Glitch**.
- **Effects** — particle bursts (confetti, stars, pixels…), flash, shine, shake. Particles fall **in front of** the card; tick *Particles fall behind the card* to put them behind.
- **Sound** — 88 built-in sounds (press any to hear it), *Random every alert*, or your own sound file with volume, delay and trim.
- **Animation file** — add your own video, GIF or image behind or in front of the card. A built-in **background remover** cuts out green/blue screen, any colour, black or white. Tick **🔇 Mute the animation's own sound** to keep only the alert's sound. Tick **🖼 Keep the background** to play a file exactly as it is (no removal); untick **When I pick a new file, remove a solid background automatically** to stop the automatic removal for new files.
- **Custom CSS** for anything else.

### The pinned preview

Tick **Pin on screen** to work on a live preview:

- **Drag** the card or the animation to move it; **scroll** over either to resize it.
- Drag the **square corner handle** to resize the card, the **round handle** to resize the animation.
- **🔓 Card / 🔓 Animation** lock a layer so it can't be moved — a locked animation stays exactly where it is while you move or resize the card.

### Overlay canvas

The alerts overlay is **1280×720** by default. You can change it (e.g. 800×300) and tick **Fit alert to canvas** so each alert fills a small box. In Fit mode the card is sized on its own, so moving the animation never resizes the card.

---

## Overlays tab

Data overlays show live information from your tracking. Each one is its own Browser Source:

| Overlay | URL | Shows |
|---|---|---|
| Current target | `/overlay/focus` | The achievement you're going for (see Focus tab) |
| Recent unlocks | `/overlay/recent` | Your latest unlocks |
| Achievement list | `/overlay/list` | Every badge in the set, with unlock animations |
| User info | `/overlay/user` | Rank, points, RetroPoints… |
| Game info | `/overlay/game` | Console, developer, genre, release date… |
| Game progress | `/overlay/progress` | Progress bars for the set and bonus sets |
| Rich presence | `/overlay/presence` | Your RetroAchievements rich presence |
| Game art | `/overlay/media` | Box art, logos, screenshots |

URLs start with `http://localhost:4747`. Pick an overlay at the top to edit it; its preview stays on screen while you scroll through the settings.

### All overlays

**⚙ All overlays** (first button) holds settings shared by every overlay:

- **Look** — transparency, panel, colours, fonts, pattern and frame, plus **text & layout**: **Text alignment** (left, centre, right or justified — badge rows, label/value boxes and headers follow it), **Heading alignment** (or the same as the text), **Vertical position** in the panel (top, middle, bottom), **Picture / badge position** (left, right or above the text), **Line spacing**, **Letter spacing**, **Letter case**, **Heading size**, **Headings & labels in capitals** and a **Text shadow** (soft, strong, accent glow or retro offset). Like everything here, each overlay can set its own.
- **Game switch animation** — see below.
- **Overlays with their own settings** — which overlays override something, with **Open** and **↺ Use All overlays**.

How it works: a change on *All overlays* applies to every overlay **unless that overlay has its own value**. Changing a colour or font on a single overlay's page makes it that overlay's own setting, marked **↺** — press ↺ to hand it back to All overlays.

### Game switch animations

When you start a different game, every overlay animates from the old game to the new one. 18 styles:

- **Whole panel:** crossfade, card flip, cube turn, zoom through, CRT power off/on, glitch swap, diagonal wipe, iris open, pixel dissolve.
- **Quick ripple:** slide & stagger, cascade, venetian blinds, shuffle in, text decode (scramble).
- **One by one** (each piece gets its own beat): pop in, tear down & build up, type on, drop in.

On **All overlays** choose one style, **Cycle** (a different one each switch) or **Random**, tick which styles to cycle through, set the speed, and optionally **play it when an overlay first appears** (OBS scene changes). An individual overlay follows All overlays unless you tick **Use its own game switch animation** on its page.

**▶ Preview** plays a switch on the current content (the outgoing copy is dimmed so you can see the change); **▶ On all overlays** plays it everywhere, OBS included. Big sets are fine — every badge animates.

### Achievement list extras

- **Unlock animation** — what a badge does the moment you unlock it: badge motion, one or two effects, floating text (`+{points}`), colours, speed, size, sound, highlight afterwards. **▶ Preview unlock animation** tries it.
- **Moving up** — when the list is sorted "unlocked first", a new unlock travels up to the other unlocked badges: fly, slide, hop, warp, zip, float & drop, spiral, bubble or jump. Choose whether it unlocks before or after moving.
- **Border on unlocked badges** — RetroAchievements style: **gold for hardcore, silver for softcore** (or one colour, hardcore only, or off), with colours, thickness and glow.

---

## Focus tab

Chooses the achievement shown on the **Current target** overlay:

- **Manual** — click a badge.
- **Automatic – next locked achievement**
- **Automatic – last unlocked**

---

## Media tab

Your uploaded videos, images, GIFs and sounds, used by your alert styles. Upload here or with any **Upload…** button in the Alerts editor; new files appear in every dropdown straight away.

- **→ WebM** makes a WebM copy of an MP4 or MOV video (OBS's Browser Source often can't play MP4).
- **Delete** removes a file. If alert styles use it, you're told which ones, and they stop pointing at it.
- **ffmpeg** — a free video tool used for *→ WebM* and for **Bake to transparent WebM** in the background remover. On Windows, **Install ffmpeg** downloads it into the app's own `tools` folder with one click.

---

## Adding everything to OBS

| Overlay | URL | Suggested size |
|---|---|---|
| Achievement alerts | `/overlay/alerts` | Your alert canvas (1280×720 default) |
| Data overlays | see [Overlays tab](#overlays-tab) | Shown on each overlay's page |

All URLs start with `http://localhost:4747`. In OBS: **Sources → + → Browser → URL**, set the width and height, and leave *Custom CSS* empty. If you run OBS as administrator, that's fine — the overlays don't need anything else.

---

## Updates and your files

- **Updates** install from this edition's GitHub page (https://github.com/jayplex/cheevo-studio-only) with one click (Setup tab), or automatically if you leave that on — automatic updates are only looked for when the app starts, never in the middle of a stream. Your settings, media and stream labels are never touched by an update; files it replaces are backed up in `.update-backup/`.
- **Private repository:** if this edition's GitHub repository is private, "Couldn't check for updates … 404" appears. Open **🔑 GitHub token** under Updates and paste a GitHub *fine-grained* token: on GitHub, avatar → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**, *Repository access* → **Only select repositories** → **Cheevo-Studio-Only**, *Permissions → Repository permissions* → **Contents: Read-only**. Click **Save & check**. The token is kept only in `config.json` on that PC and never shown again. Everyone who uses the app needs a token from an account that can see the repository.
- **Your files** live next to the app: `config.json` (settings and your API key — keep it private), `media/` (your uploads), `stream-labels/` (text files for OBS).

---

## Troubleshooting

**An alert or overlay doesn't show in OBS.** Check the app is running (Setup tab). Right-click the Browser Source → **Refresh**. Make sure the URL starts with `http://localhost:4747`.

**An alert video shows the card but no video.** Use WebM files — OBS's Browser Source often can't play MP4. Press **→ WebM** on the Media tab to convert one.

**Something looks wrong after an update.** Refresh your OBS sources. The files the update replaced are in `.update-backup/<old version>/`.

---

## What's new

The change list is shown on the Setup tab after each update.

- **1.25.9** — Millisecond settings (Stay on screen, enter/exit durations, delays, sound timings…) have a box next to the slider where you can type milliseconds (8000) or seconds (8s, 1.5 sec, 1m) — it's converted to ms for you.
- **1.25.8** — Alerts tab → Animation: **Stay on screen** now goes up to 60 seconds.
- **1.25.7** — Overlays: text alignment (centre, right, justified…), heading alignment, vertical position, picture position, line and letter spacing, letter case, heading size and text shadows.
- **1.25.6** — Automatic updates are only checked when the app starts, never mid-stream.
- **1.25.5** — RetroAchievements is checked every 30 seconds.
- **1.25.4** — Updates can come from a private GitHub repository: paste a read-only GitHub token under Setup → Updates → 🔑 GitHub token.
- **1.25.3** — Keep the background option for alert animations; automatic background removal can be switched off.
- **1.25.2** — Stop Cheevo Studio and other yes/no questions now ask inside the page (works in OBS docks and app browsers). Cleanup of leftover options from features this edition doesn't have.
- **1.25.1** — The tracker-only edition: Setup, Themes, Alerts, Overlays, Focus and Media, with its own updates from https://github.com/jayplex/cheevo-studio-only. No Twitch, chat or chatbot.
- **1.20.5** — Game switch animations animate every badge in big sets.
- **1.20.2** — Per-style 🔇 *Mute the animation's own sound* for achievement alerts.
- **1.20.0** — ⚙ All overlays page with per-overlay overrides; the preview stays on screen.
- **1.19** — Game switch animations (18 styles), cycle/random, play on scene change.
- **1.18** — Cyberpunk Netrunner theme, Glitch animation, circuit pattern, new sounds and fonts.
- **1.15** — Gold/silver borders on unlocked badges.
- **1.14** — Bigger list unlock effects and move-up animations.
- **1.13** — Layer locks and resize handles; particles in front of the card.
