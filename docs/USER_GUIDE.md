# Cheevo Studio (Tracker edition) — User Guide

*Guide for version 1.35.24. The guide is updated with every release; the copy in your app folder (`docs/USER_GUIDE.md`) matches the version you have installed.*

Cheevo Studio tracks your RetroAchievements progress while you play and turns it into stream graphics: unlock alerts and overlays. This is the **tracker-only edition**: it has the Setup, Themes, Alerts, Overlays, Focus, Media and Guide tabs, all about tracking RetroAchievements on stream. Everything runs on your own PC and shows up in OBS (or Streamlabs, Meld, or any app with a **Browser Source**).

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
10. [Stream tools: hunts, goals, OBS & more](#stream-tools-hunts-goals-obs--more)
11. [Updates and your files](#updates-and-your-files)
12. [Troubleshooting](#troubleshooting)
13. [What's new](#whats-new)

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
| **Setup** | Your RetroAchievements account, what's being tracked, game images, updates, stream labels, the pre-stream check, settings export / import and OBS |
| **Themes** | One-click looks for every alert and overlay |
| **Alerts** | Design the achievement unlock / beaten / mastery alerts |
| **Overlays** | Style the data overlays (recent unlocks, achievement list, progress…) |
| **Focus** | Choose the "current target" achievement, the achievement hunt and the session goal |
| **Media** | Your uploaded videos, images and sounds, and the ffmpeg installer |
| **Guide** | This guide, inside the app — with contents and search. It always matches the version you have installed. |

The dot at the top right shows whether tracking is running and which game it's tracking.

---

## Setup tab

- **RetroAchievements account** — username and Web API key. *Save & start* begins tracking.
- **Now tracking** — the game you're playing, picked up automatically from RetroAchievements. Bonus, specialty and exclusive sets are tracked alongside the main set, each with its own progress and mastery alert.
- **Game images** — images come from RetroAchievements by default. If you use **LaunchBox**, point the app at your LaunchBox folder to use your own box art, 3D boxes, clear logos, carts, fanart and screenshots instead.
- **Updates** — check for and install new versions (see [Updates](#updates-and-your-files)).
- **🖥️ App window** — run Cheevo Studio in its own window with its own icon on the taskbar (Windows) or Dock (Mac). Install it from **Edge** (⋯ → Apps → *Install this site as an app*), **Chrome** (the install icon in the address bar) or **Safari** on a Mac (File → *Add to Dock*), or press **🖥️ Install** on the card. Then pin it. **When I start Cheevo Studio, open…** picks what `start.bat` / `start.sh` opens. **Start Cheevo Studio when I log in** starts it in the background when you log in, and can open its window too. If you open the window while Cheevo Studio isn't running, it says so and opens by itself once it starts.
  - **Start Cheevo Studio when I open the app window** (Windows, on by default once it's installed) — open the taskbar or Start-menu icon and Cheevo Studio starts by itself, with a start-up screen until it's ready. No `start.bat` needed. The first time, the browser asks whether to open Cheevo Studio (it may call it *Windows Script Host*): tick **Always allow**, then choose **Open**. If you renamed or moved the folder, run `start.bat` there once so the icon knows the new place. On a Mac or Linux, use *Start when I log in* instead.
  - Once you've opened the installed window, `start.bat` opens that and not a browser tab (unless you choose *a browser tab*).
- **Stream labels** — text files (current game, points, progress…) that OBS *Text* sources can read.

---

### 👁 Checking a key you entered

Boxes where you type or paste a key or password (RetroAchievements, GitHub, OBS, voice server) show dots. Click the **eye** at the end of the box to see the key, and click it again to hide it. It also hides itself after 30 seconds. Looking at a key doesn't change it.

- If you're live, the app asks first, because viewers would see the key if this window is on your stream.
- Keys can only be shown on the computer the app runs on, opened at `localhost`.

### ↕️ Sorting lists

- **Lists** have a **Sort** menu: by name, newest, size, how often it's used and so on, depending on the list.
- Sorting only changes what you see. The saved order stays as it was: pick the first choice in the menu to see it again.
- Each list remembers your choice in that browser.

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
- **Sound** — 93 built-in sounds, including 🚂 train sounds — steam whistle, choo-choo, locomotive bell, diesel horn, clickety-clack (press any to hear it), *Random every alert*, or your own sound file with volume, delay and trim.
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

### 📢 Read alerts out loud

At the bottom of the Alerts tab. A voice says a line after the alert's sound, on the alerts overlay (tick **Control audio via OBS** on that Browser Source so it reaches your stream).
- **Which alerts:** achievement unlocked (off by default), rare achievement, mastery and game beaten — each with its own line (`{title}` `{points}` `{unlockRate}` `{game}`) and a **▶** button to hear it.
- **Voice:** the built-in browser voice (works right away, sounds robotic, and OBS may have no voices), or a voice server on your network — OpenAI-style such as **Kokoro-FastAPI** (e.g. `http://192.168.1.20:8880`, voice `af_heart`) or **Piper**.
- **Starts after** sets how long after the alert begins the voice starts.

## Overlays tab

Data overlays show live information from your tracking. Each one is its own Browser Source. **📐 Canvas size:** every overlay has a *Canvas size* picker at the top of its settings — 1920 × 1080, 1440p, 4K, 720p, vertical, or your own width × height. It's the Browser source size to use in OBS (the preview and the OBS line under the address follow it). On **⚙ All overlays**, *📐 Apply to all* sets every overlay at once, alerts included.

The overlays:

| Overlay | URL | Shows |
|---|---|---|
| Current target | `/overlay/focus` | The achievement you're going for (see Focus tab). **📏 Auto-size** (on by default): the badge and text grow or shrink to fill the panel — short titles get big, long descriptions get smaller; *How much of the panel to fill* sets the room left around it. |
| Recent unlocks | `/overlay/recent` | Your latest unlocks |
| Achievement list | `/overlay/list` | Every badge in the set, with unlock animations |
| User info | `/overlay/user` | Rank, points, RetroPoints… |
| Game info | `/overlay/game` | Console, developer, genre, release date… |
| Game progress | `/overlay/progress` | Progress bars for the set and bonus sets |
| Rich presence | `/overlay/presence` | Your RetroAchievements rich presence |
| Game art | `/overlay/media` | Box art, logos, screenshots |
| 🗺️ Map & guide | `/overlay/map` | Game maps that follow where you are, pins, the achievement guide and a step checklist |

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

### 🗺️ Map & guide overlay

`http://localhost:4747/overlay/map` — add it to OBS at 1920×1080 (see-through), above your game. Settings and controls: **Overlays tab → 🗺️ Map & guide**.

- **Find a map** — searches your own maps for the game you're tracking and **VGMaps.com** (full maps of retro games, by console). Type an area (*maridia*, *world 2*, *dungeon 3*) or press **All maps for this game**, then click one to put it on screen. You can also paste the address of any web page with maps (a wiki, a guide) and pick from its pictures. Pictures are cached in the `map-cache` folder, so they load instantly next time. The map's source is credited on screen. Games sold under another name elsewhere (*Dragon Quest* = *Dragon Warrior*, *Rockman* = *Mega Man*) are found by either name; if nothing comes up, type the name it's sold under in your country and press **Search** — it's remembered for that game.
- **Follow where I am** — when RetroAchievements Rich Presence names an area ("Samus is in Maridia"), that area's map comes up by itself (unless you've picked one yourself — untick *Not while I've picked a map myself* to always follow). Try it with a typed line.
- **On screen now** — Show / Hide, previous / next map, zoom, and click the small map to move the view there. Switch to **📍 Click drops a pin** and click to place *You are here* (red), *Go here* (gold), notes and warnings, with labels. Big maps pan slowly by themselves.
- **Your own maps** — add a picture (upload or address) per game; they always come first.
- **📖 Achievement guide** — the game's RetroAchievements guide (when it has one): **Show guide card** puts the part about your target achievement (or any you pick) on screen; **Read it here** shows it in the app.
- **🧭 Step-by-step** — type your own steps for an achievement, one per line, and press **Use these steps**: the checklist appears on screen with the current step highlighted. Move along with **Next step / Back** or a Stream Deck button.
- **⚠️ Missable achievements** — the ones RetroAchievements marks missable, with ✅ for those you have.
- **📍 You are here** (off until you turn it on) — puts a marker on the map where you are in the game. Every few seconds the app takes a small picture of your game from OBS and finds it on the map. **Works for 2D games whose maps are stitched from real screens** (Metroid, Zelda, Castlevania, Mega Man …), not 3D games. Needs OBS connected. Pick the OBS source with your game (or **Pick automatically**), and the console's screen size if **Auto** doesn't find you. Press **Test now** to see the picture and how sure it is. Choose the marker (dot, ring, your RA avatar, an emoji or a box), a trail, and whether the map keeps it in view. Shader / CRT filters make finding you harder. Stream Deck: `/api/map/here-toggle`. **Where the game is in the capture:** *Find it* (default) skips a bezel, border or side art by watching which part of the picture moves — give it a few seconds of play; it keeps the game centred and also tries the NES / SNES pixel shape (8:7, a bit narrower than 4:3), keeping what matches per map. **Status bars are found by themselves** (rows that never change while you walk from room to room, plus the usual sizes) — set them by hand only if that fails; *The whole capture*; or *I'll set the edges*. **Test now** shows the game area it uses in a green box. The default marker is a big bouncing 📍 pin with a label (*YOU*, or your own text); tick **🔦 Spotlight** to dim the map around you. A far jump that isn't very sure has to be seen twice before the pin moves. **🔁 Finding the map without Rich Presence:** when your game picture isn't on the map on screen a few times in a row, it's checked against all of this game's maps (at most every 10 s) and the one it's on comes up — no Rich Presence or AI needed. A map you picked yourself is left alone. **Look-alike rooms** (Zelda's dungeons): one screen can match several rooms equally well, so the pin doesn't jump to one of them — it follows you room by room from a known spot. To give it that spot, press **📍 I'm here** (next to the map preview, or in this card) — the map opens big — and click your room. **🗗 Pop out** (next to the map preview) opens the live map overlay in a window of its own, with a dark background — move it to another screen, resize it, or add it to OBS as a Window Capture. **🚪 Look-alike rooms** (in the same card): *🚪 Door tracking* watches the screen scroll into the next room and moves the pin one room that way — in look-alike rooms the app looks more often (*look every*, default 0.6 s) so it sees the scroll. If the rooms are truly identical, a scroll can read both ways; then only a side that has a look-alike room counts. *🧭 The status-bar map:* when the game shows a little map with your dot (Zelda’s top-left map), the dot moving one cell moves the pin one room; the cell size is learned as you play. The status line says how you were found (🚪 / 🧭 / 🎮). **🎮 Exact room from the game’s memory (RetroArch only, off by default):** in RetroArch turn on *Settings → Network → Network Commands* (port 55355), then tick *🎮 Exact room from the game’s memory*. The app reads the room number the game keeps in memory — built in for *The Legend of Zelda* ($EB); for another game type its room address (hex, from a RAM map of the game) and how many rooms a row has, then **💾 Save** and **🔌 Test**. Press **📍 I’m here** once to line it up with the map on screen; after that every room change moves the pin right away, and the picture match only fine-tunes the spot inside the room. **🗑 Line up again** if it drifts.
  - **🎯 Pin on your character** — the pin goes on your character, and it learns what your character looks like in each game (colours and size) and where the game usually keeps you on screen. Busy scenery like waterfalls, plus ladders and poles, isn't mistaken for you. When it can't tell which one is you, it puts the pin in the middle of the screen. If it keeps following the wrong thing, press **🎨 Forget my look in this game**.
  - **⚔️ Battles & menus** — when the game leaves the map for a battle or a menu, the pin stays where you were (marked ⚔️). It doesn't hunt through other maps or hide the map. The app learns each game's battle and menu screens: each time you come back to the same spot after one, it remembers that screen. Rich Presence saying you're in a battle counts too. **🎨 Forget my look & battle screens in this game** clears what it learned.
  - **🗂️ Finding your way around these settings** — click a section's title to fold or open it. The bar at the top has **🔎 Find a setting…** and **Jump to a section**. The rarely-changed tracking options are under **⚙️ Fine-tuning**.

**📚 Which of my games have maps?** (Map & guide; it reads your LaunchBox game list even with the LaunchBox link off) goes through your whole LaunchBox library: it finds each game on RetroAchievements (the name the map search really uses), runs the same VGMaps search, and lists the games *with maps* (and which ones) and *without*, per system too. It takes a few minutes; filter the list by name or system. The result is kept (`library-maps.json`) until you check again.

- **🎯 Target pin & ➰ the way there** — click **✋ Place** and then the map preview to drop a 🎯 pin where you're heading; a moving dotted line runs from your 📍 pin to it, with an arrow at the edge when it's off-screen.
- **⚠️ Missable alarm** — when you enter a place (Rich Presence or the map changes) with a missable you haven't got, a “Don't leave without: …” card shows over the map. Once per place. **🎯 Only warn about these kinds:** tick it to be warned only about locked achievements that are 🛡️ bosses without taking damage, 🔑 secret / hidden items, or ⚡ power-ups & upgrades (heart pieces, energy tanks …) — labelled missable or not — each kind can be switched off.
- **💀🏆 Deaths & unlocks on the map** — every unlock is marked with its badge where your 📍 pin was; mark deaths with **+💀 Death here** or Stream Deck `/api/map/death` — they show as a red glow. The card says where you die most.
- **🧩 Build your own map while you play** — for games or areas VGMaps doesn't have: name it, press **Start**, and play; the app stitches your screens into a map, with a live preview, Pause, Undo and **Stop & save**. It's saved as one of your own maps, so 📍 can find you on it. Needs OBS.
- **Stream Deck / hotkeys:** open `http://localhost:4747/api/map/next`, `/prev`, `/show`, `/hide`, `/step-next`, `/step-back`.
- **Look:** side, middle, top, bottom, or **Fill the whole source** — the cards and map fill the Browser source edge to edge, so you can make the source any size or shape (e.g. 700×900) and move, size and crop it in OBS; size; dark / light / retro / see-through panels; border colour; corners; how it comes in; hide after a time; pan speed; pin style; which cards show.

---

## Focus tab

Chooses the achievement shown on the **Current target** overlay:

- **Manual** — click a badge.
- **Automatic – next locked achievement**
- **Automatic – next locked after the one I pick** — click a badge to set where to start. It shows that one while it's locked; once it's unlocked (or if it already was), it moves to the next locked achievement after it in the list, not back to the start. When it reaches the end it goes back to the first locked one.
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
| 🗺️ Map & guide | `/overlay/map` | 1920×1080 |

All URLs start with `http://localhost:4747`. In OBS: **Sources → + → Browser → URL**, set the width and height, and leave *Custom CSS* empty. If you run OBS as administrator, that's fine — the overlays don't need anything else.

---

## Stream tools: hunts, goals, OBS & more

### 🧪 Pre-stream check

Press **▶ Run the check** before going live: Cheevo Studio plays an achievement unlock, a rare achievement, a mastery,
a game beaten, the game-switch animation on your data overlays and an achievement-list unlock, one after another.
- Watch OBS and press **✓** for each one you saw, **✗** for any that didn't show. **▶** on a row plays just that one.
- Untick what you don't use (remembered). **Wait between samples**: type 8000 or 8s. **■ Stop** clears the screen.
- **📡 Overlays connected right now**: 🟢 open in OBS, 🟡 open in a browser but not OBS, 🔴 not open (with the URL to add).
  The preview in the app's Overlays tab doesn't count.

### 💾 Export settings / 📂 Import settings (Setup tab) — new in this edition

**💾 Export settings** saves alert styles, overlays, theme, tracking options and LaunchBox settings to one file —
never your RetroAchievements key or GitHub token, so it's safe to share. **📂 Import settings…** shows what would change,
part by part, lets you untick parts, asks before applying, and saves a safety copy in the `backups` folder first.
Your key and RetroAchievements username on this PC stay as they are. Backups from the full edition of the app import too
(settings this edition doesn't have are skipped). Tick **Include my media files** (on by default) and the export is a **.zip** with your settings *and* everything in the `media` folder — videos, sounds, images and animations. Import that .zip the same way: the preview adds a **🎞 Media files** line (how many are new or different) that you can untick. Files you already have that the backup would replace are kept in `backups/media-before-import-…` first. **📦 Import everything…** does it all in one go: you pick the file, confirm once, and every part of the settings, the media files and (in your own full backups) the sign-ins come in. A settings-only .json has no media in it, so make the file with **Include my media files** ticked (or **📦 Back up everything**) when you want the media too.

### 🎯 Achievement hunt

Pick a few achievements to go for and show them as a live checklist.
- **Where:** Focus tab → 🎯 Achievement hunt. Press **🎯 Pick achievements** (or set *Clicking a badge* to 🎯), then click badges. Reorder with ▲▼, remove with ✕, or **Clear the list**. Each game keeps its own list; lists are saved.
- **Overlay:** `http://localhost:4747/overlay/hunt` (Overlays → Achievement hunt): badge, title, points, description, progress (3/5, %, bar), tick box style, struck-through / highlighted / faded, where unlocked ones go, tick-off animation (motion, effect, text, sound) and a “Hunt complete!” banner. **▶ Preview a tick** shows it.

### 🏁 Session goal

- **Where:** Focus tab → 🏁 Session goal: achievements, points, RetroPoints, completion % or master the game, with a name for the overlay. Counts from the start of the session; a new session starts after a break (4 hours by default, changeable) or with **↺ Start a new session**.
- **Overlay:** `http://localhost:4747/overlay/goal` (Overlays → Session goal): bar styles, colours, numbers/percent placement, and a celebration (effects, sound, glow, “Goal reached!” text). **▶ Preview the celebration** plays it.

### 💎 Legendary ultra-rare alert style

New built-in alert style for unlocks by ≤ 1% of players (big glow, stars, shake, flash, sound), checked before “Ultra rare (≤ 3%)”. Added once to existing setups unless you already have a ≤ 1% style; if deleted, the **💎 Add ultra-rare alert style** box under the Alerts style list brings it back with the % you choose.

### 🎥 OBS (bottom of the Setup tab)

Cheevo Studio can talk to OBS directly and switch scenes when you unlock something. It uses the WebSocket server built into OBS 28 and newer, so there's nothing extra to install.

**Switch on OBS's WebSocket server (one time):**
1. In OBS, open **Tools → WebSocket Server Settings**.
2. Tick **Enable WebSocket server**. Leave the port at **4455** unless you changed it.
3. Leave **Enable Authentication** on, press **Show Connect Info** and copy the **Server Password**. (You can also switch authentication off and leave the password empty.)
4. Press **Apply** in OBS.
5. On Cheevo Studio's **Setup** tab, scroll to **OBS connection**, tick **Connect to OBS**, paste the password and press **Connect now**. **Test these settings** checks them without changing anything.

It still works if OBS runs as administrator. If Windows Firewall asks about OBS, allow it on private networks. The password stays on this computer and is never shown in the browser. If the connection drops, for example because OBS was closed, Cheevo Studio keeps trying again in the background. With a wrong password it stops and asks you to fix it.

**🤖 Scene autopilot.** Add rules like **"👑 Mastery → Celebration scene for 15 seconds"**. When it happens, OBS switches to that scene. When the timer you set runs out, OBS goes **back to the scene you were on**.
- Events: mastery, beaten game, rare unlock (you choose the % of players) and any achievement.
- **▶ Try** runs a rule right away. **↩ Back now** ends a switch early.
- If an unlock also masters the game, the mastery rule wins. Other switches that come during a timer wait their turn (up to 5). At the end you always go back to the **first** scene you were on.
- If you switch scenes yourself while a timer runs, Cheevo Studio leaves you there and doesn't switch you back.
- **Only while OBS is streaming**: rules only fire while you're streaming.
- Test alerts don't move your scenes. Only real unlocks do.
- If you rename a scene in OBS, your rules, BRB scene and volumes are updated to the new name.

**💤 BRB when idle.** If you unlock nothing for a set number of minutes, OBS switches to your BRB scene. When you unlock something again, it goes back to the scene you were on. Switching scenes yourself ends BRB. By default this only runs while OBS is streaming, and the clock starts when you go live.

**🔊 Alert volume per scene.** Set how loud alerts are on each OBS scene, for example 40% on "Just Chatting" and 100% on your game scene. "Every other scene" covers the rest. Double-click a scene to reset it to that value. The volume changes the moment you switch scenes, even during an alert. Above 100%, only the built-in chiptune sounds get louder, because videos and sound files are already at full volume.

**📜 Scene switches** lists what the autopilot did and why.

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

- **1.35.24** — ↕️ Sort your lists: media files (with a search box), OBS rules, the map library and the Focus tab's achievements each have a Sort menu. Sorting only changes what you see, never the saved order, and each list remembers your choice.
- **1.35.23** — ⚡ Faster and lighter: videos in the control page only load and play while you can see them (it used to download and play every one at once), pages and OBS sources no longer download files they already have, and video files are properly closed after use.
- **1.35.22** — 📂 Import: the overall look from “All overlays” is no longer skipped on a new PC, and the list now warns when the file has no videos, pictures and sounds in it.
- **1.35.21** — 👁 Every box where you enter a key or password now has an eye button: click it to see the key and check it's right, click again to hide it (it hides itself after 30 seconds). It warns you first if you're live, and keys can only be shown on the computer the app runs on. 🖥️ App window on Windows: opening its icon now starts Cheevo Studio by itself, behind a new start-up screen with the big logo — no start.bat needed (the browser asks once: tick Always allow, then Open). Once it's installed, start.bat opens the app window, never a browser tab.
- **1.35.20** — 🖥️ Fixed: the installed app window couldn't be dragged — it hid its title bar. It now has a normal title bar again (if your installed window still has none, click the ˅ arrow at its top right to show it, or reinstall the app). When the title bar is hidden, you can drag the window by the app's top bar.
- **1.35.19** — 🖥️ Fixed: “Open the app window now” opened the browser hidden on Windows, so no window appeared. It now shows up.
- **1.35.18** — 🖥️ Fixed: “Open the app window now” (and start.bat) could open terminal windows over and over instead of the app — it mistook your own “Cheevo Studio” shortcut (to start.bat) for the installed app window. Only the browser's real app shortcut is used now, and the window is never opened twice within 20 seconds.
- **1.35.17** — 🖥️ App window: Cheevo Studio can now run in its own window with its own icon on your taskbar / Dock (Windows and Mac). New Setup card “🖥️ App window”: install it as an app from Edge or Chrome (Safari on a Mac: Add to Dock) — no download, no security warnings — then start.bat / start.sh opens that window instead of a browser tab. Optional “Start Cheevo Studio when I log in”. If the window opens while Cheevo Studio isn't running, it says so and opens by itself once it starts. New app icon. Automatic updates also look again every 6 hours while the app is left running, never mid-stream.
- **1.35.16** — 📦 Import everything: a new “📦 Import everything…” button next to Import settings brings in all of a backup at once — every part of your settings, the media files in it and (in your own full backups) the sign-ins — after one confirmation. The import preview has an “📦 Import everything” button too. If you pick a settings-only .json, it tells you there's no media in that file and how to make one that has it (“Include my media files” or “📦 Back up everything”).
- **1.35.15** — ⚔️ Map: battles and menus no longer lose your spot. The app learns each game's battle (and menu) screens — after you come back to the same spot — and when one shows up again, the pin stays where you were (marked ⚔️) instead of hunting through other maps or hiding the map. Rich Presence saying you're in a battle counts too. 🗂️ The Map & guide settings are tidier: every section folds (remembered), a sticky bar has “🔎 Find a setting…” and “Jump to a section”, and the rarely-changed tracking options sit under “⚙️ Fine-tuning”.
- **1.35.14** — 🎯 Map pin on your character, smarter: it learns what your character looks like in each game (and where the game keeps you on screen), so it picks you out from enemies. Waterfalls and other busy scenery are no longer mistaken for you, ladders and poles are ignored, the plain map is shown instead of its “(Enemies)” copy, the pin glides instead of hopping, and the character search runs off the page's main thread so the overlay doesn't stutter. New in 📍 You are here: “🎨 Forget my look in this game”.
- **1.35.13** — 📍 Map: animated backgrounds no longer throw the search off — whatever animates or moves between two pictures (waterfalls, flowing water, flickering lights, characters) is left out of the comparison, since the map shows it differently. Mega Man 2's Bubble Man stage went from ~45% to ~73% matches (found instead of lost).
- **1.35.12** — 📍 Fixed: the mouse pointer (or a small emulator icon) in the game capture made the map think the game picture was wider than it is, so it searched at the wrong size and couldn't find you.
- **1.35.11** — 🗺️ Fixed: the map didn't come up by itself when Rich Presence named where you are — since 1.59.0 the look-alike-room settings had taken over the “Switch the map to where I am” switch. They now live separately, and with 📍 You are here on, the map comes up on its own (new “Bring the map up by itself” option, on by default) and hides again while it can't find you.
- **1.35.10** — 🎯 Map pin on your character, rebuilt: it now lines the map up with your game picture exactly (emulators stretch the picture a few %), compares them in colour, skips VGMaps' printed labels, and picks your character out of whatever the map doesn't have. Tested on real TMNT and Lufia screenshots: the pin lands within a few pixels of the character; when it can't tell, it stays on the middle of the screen.
- **1.35.9** — 📍 Character pin: VGMaps' printed labels (“START”, room letters) are no longer mistaken for your character, and when it isn't sure which sprite is you it keeps the pin in the middle of the screen instead of jumping to an enemy.
- **1.35.8** — 📍 The map pin now goes on your character, not just the middle of the screen: whatever is on screen but not on the map (the sprites) is found and the player's one is followed — big help in games that don't keep you centred (single-screen rooms, side-scrollers). Map & guide → 📍 You are here → “Put the pin on my character”.
- **1.35.7** — 📍 The map overlay hides itself when it can’t find you on any map for 10 seconds — it keeps looking and slides back in as soon as it finds you (Map & guide → 📍 You are here → “Hide the map while it can’t find me”, seconds adjustable; the pop-out window stays up).
- **1.35.6** — 📍 Map finds you faster when you change area: every map of the game is prepared in the background, the all-maps check runs at the screen size your maps already matched at (about 5× quicker), and while lost it looks every ~1 s for a bit.
- **1.35.5** — 📍 Map: lost after leaving a room or town? It now checks the maps you were just on and the world map first, in full detail, so it switches back in a second or two instead of searching every map (a big overworld was often missed).
- **1.35.4** — 📍 Map pin: a spot that's clearly the only match on the map now counts even when map labels or colour filters keep its score just under the bar (e.g. Lufia's overworld, where the town name is printed on the map).
- **1.35.3** — Importing a full backup from Stream Station brings its RetroAchievements key too, and tracking starts again by itself.
- **1.35.2** — 💾 Export can include your media files (a .zip), and importing it brings them back.
- **1.35.1** — 🎯 Focus mode “next locked after the one I pick”.
- **1.35.0** — ⚠️ missable alarm: “Only warn about” no-damage bosses, secret items and power-ups.
- **1.34.2** — 🗺️ VGMaps finds more of your games (names written differently, accents, “Order…”, 32X / Sega CD).
- **1.34.1** — 📚 the library check works with the LaunchBox link off.
- **1.34.0** — 📚 Map & guide: check which of your LaunchBox games have VGMaps maps.
- **1.33.3** — 🗺️ maps with an apostrophe in the name (Link’s Awakening…) are found.
- **1.33.2** — 🗺️ Game Boy / Game Boy Color maps are found again.
- **1.33.1** — 📏 the Current target overlay sizes its badge and text to fill the panel.
- **1.33.0** — 📐 a canvas size picker on every overlay, and one to set them all.
- **1.32.3** — 🔊 new train sounds; file pickers fit the settings card.
- **1.32.2** — 📍 status bars and the game’s shape inside side art are found by themselves.
- **1.32.1** — 🎮 RetroArch Test works before you save the address.
- **1.32.0** — 📍 look-alike rooms: door tracking, the status-bar map dot, exact room from RetroArch’s memory.
- **1.31.7** — 🗗 pop the map out into its own window.
- **1.31.6** — 📍 “I'm here” opens the map big: click your room and the pin follows you.
- **1.31.5** — 📍 look-alike rooms no longer make the pin jump; “I'm here” lets you click your spot.
- **1.31.4** — 🗺️ quest names on Zelda's maps, “Overworld” finds the main map.
- **1.31.3** — 🗺️ same-named maps are told apart (Zelda's First / Second Quest).
- **1.31.2** — 🗺️ the map keeps your zoom when it switches maps and after a restart.
- **1.31.1** — 📍 the right map is found in games with a status bar (Castlevania).
- **1.31.0** — 🗺️ 🎯 a target pin with ➰ a route to it, ⚠️ a missable alarm when you enter an area, 💀🏆 unlocks (and deaths you mark) on the map, and 🧩 build your own map while you play.
- **1.30.1** — 🗺️ switching games no longer keeps the last game's map; the new game's map is found from your picture; a status bar on the game screen is left out by itself.
- **1.30.0** — 📍 finds the right map from your game picture alone, when Rich Presence doesn't say where you are.
- **1.29.2** — 🗺️ the map no longer ends up hidden after a restart.
- **1.29.1** — Rich Presence updates within ~15 seconds, and the map follows it better (Knight's Capital of Science → Knight Man).
- **1.29.0** — 📍 better you-are-here detection (skips bezels and borders) and a big, bright pin with a spotlight.
- **1.28.5** — 🗺️ the map stays on screen through app restarts and updates.
- **1.28.4** — 🗺️ the map overlay can fill the whole Browser source, to size and crop it in OBS.
- **1.28.3** — 🗺️ fixed: maps listed with a region tag (Final Fantasy V (J)) or two names are found.
- **1.28.2** — 🗺️ fixed: maps of popular games on VGMaps (like Dragon Warrior) are found again.
- **1.28.1** — 🗺️ maps are found for games listed under another region's name (Dragon Quest → Dragon Warrior).
- **1.28.0** — 📍 You are here: the map shows where you are in 2D games, found from your OBS game picture.
- **1.27.0** — 🗺️ Map & guide overlay: maps that follow where you are, pins, the achievement guide, step-by-step checklists and missables.
- **1.26.4** — 📢 Read alerts out loud: a voice reads achievement alerts (Alerts tab, at the bottom).
- **1.26.3** — Confetti no longer flashes in the top-left corner first.
- **1.26.2** — The list overlay's "Moving up" styles now look clearly different from each other.
- **1.26.1** — A **Guide** tab: this guide inside the app, with contents and search, always matching your version.
- **1.26.0** — Big update: 🎯 Achievement hunt (pick achievements, live checklist overlay), 🏁 Session goal bar overlay, 💎 Legendary ultra-rare alert style, 🎥 OBS scene autopilot that returns to your scene after the time you set, BRB when idle and alert volume per scene, 🧪 Pre-stream check button and 💾 settings export / import on the Setup tab.
- **1.25.9** — Millisecond settings (Stay on screen, enter/exit durations, delays, sound timings…) have a box next to the slider where you can type milliseconds (8000) or seconds (8s, 1.5 sec, 1m) — it's converted to ms for you.
- **1.25.8** — Alerts tab → Animation: **Stay on screen** now goes up to 60 seconds.
- **1.25.7** — Overlays: text alignment (centre, right, justified…), heading alignment, vertical position, picture position, line and letter spacing, letter case, heading size and text shadows.
- **1.25.6** — Automatic updates are only checked when the app starts, never mid-stream.
- **1.25.5** — RetroAchievements is checked every 30 seconds.
- **1.25.4** — Updates can come from a private GitHub repository: paste a read-only GitHub token under Setup → Updates → 🔑 GitHub token.
- **1.25.3** — Keep the background option for alert animations; automatic background removal can be switched off.
- **1.25.2** — Stop Cheevo Studio and other yes/no questions now ask inside the page (works in OBS docks and app browsers). Cleanup of leftover options from features this edition doesn't have.
- **1.25.1** — The tracker-only edition: Setup, Themes, Alerts, Overlays, Focus and Media, with its own updates from https://github.com/jayplex/cheevo-studio-only.
- **1.20.5** — Game switch animations animate every badge in big sets.
- **1.20.2** — Per-style 🔇 *Mute the animation's own sound* for achievement alerts.
- **1.20.0** — ⚙ All overlays page with per-overlay overrides; the preview stays on screen.
- **1.19** — Game switch animations (18 styles), cycle/random, play on scene change.
- **1.18** — Cyberpunk Netrunner theme, Glitch animation, circuit pattern, new sounds and fonts.
- **1.15** — Gold/silver borders on unlocked badges.
- **1.14** — Bigger list unlock effects and move-up animations.
- **1.13** — Layer locks and resize handles; particles in front of the card.
