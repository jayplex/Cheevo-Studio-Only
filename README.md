# Cheevo Studio — Tracker edition

A RA for streamers, with OBS overlays and an achievement alert designer. This is the **tracker-only edition** of [Cheevo Studio](https://github.com/jayplex/cheevo-studio): it has just the **Setup, Themes, Alerts, Overlays, Focus and Media** tabs, with no Twitch, chat or chatbot features. It works with any streaming app that has a Browser Source (OBS, Streamlabs, Meld…) and runs on Windows, macOS and Linux.

📖 **[Read the user guide](docs/USER_GUIDE.md)**: every tab and feature explained.

- **Alerts** for achievement unlocks, game beaten, mastery, and batches when several unlock at once.
- **38 themes**, applied with one click from the Themes tab and filterable by era (8-bit, 16-bit, 3D & Y2K, Arcade, Computers, Handheld, Moods). Each one styles every alert type and your overlays, with its own pattern, frame, particles and sound.
- **Alert designer** with a live preview: layouts, colours, gradients, fonts, text templates, 14 animations, confetti and other effects, sounds, and custom CSS.
- **Rules:** each unlock uses the first style whose rule matches (points range, unlock rate, type, core or bonus set). For example, 25+ point unlocks get confetti and an ultra-rare unlock gets its own look.
- **88 built-in sounds** in seven groups, plus *Random every alert*. They are synthesised live, so there are no files to download. You can also upload your own sound files.
- **Your own animations** (webm, mp4, mov, gif, png, webp) with a built-in **background remover** for green or blue screen, any picked colour, black or white backgrounds, plus a one-click bake to transparent WebM.
- **Media library** (Media tab): upload, preview and delete your files, convert MP4 to WebM, and install ffmpeg with one click.
- **Bonus sets:** bonus, specialty and exclusive sets are tracked alongside the main set, each with its own progress and mastery alert.
- **Overlays:** focus achievement, recent unlocks, achievement grid, user info, game info, game progress bar, rich presence and game art, with shared “All overlays” settings and game switch animations.
- **LaunchBox artwork (optional)**: use the box fronts, 3D boxes, clear logos, carts, fanart and screenshots already on your PC in overlays and alerts.
- **Stream-label text files** for OBS text sources.
- **Automatic updates** from this GitHub repository. Your settings and media are never touched.

## Run it

1. Install **Node.js 18 or newer** (https://nodejs.org). Nothing else is required; there are no npm packages.
2. Start the app: double-click `start.bat` (Windows) or run `./start.sh`. It runs in the background, so its window closes by itself and your browser opens. Stop it with **Stop Cheevo Studio** on the Setup tab. To watch its messages in a window instead, run `node server.js`; background runs write them to `cheevo-studio.log`.
3. Open **http://localhost:4747**, enter your RetroAchievements username and **Web API key** (retroachievements.org → Settings → Keys), and press **Save & start**.
4. In OBS, add a **Browser Source** for each overlay you want. The Overlays tab shows each URL and its recommended size.

Settings save to `config.json` as you edit, and overlays update live, with no need to refresh the Browser Source.

Optional: install **ffmpeg** (one click on the Media tab on Windows) to convert MP4 videos to WebM and to bake keyed animations to transparent WebM.

> This edition uses the same port (4747) as the full Cheevo Studio, so run one or the other, not both at once. To run it on another port, start it with `PORT=4748`.

## Overlay URLs

| Overlay | URL | Default size |
|---|---|---|
| Alerts | `http://localhost:4747/overlay/alerts` | 1280×720 (change it under **Alerts → Overlay canvas**) |
| Focus achievement | `http://localhost:4747/overlay/focus` | 640×160 |
| Recent unlocks | `http://localhost:4747/overlay/recent` | 520×600 |
| Achievement list | `http://localhost:4747/overlay/list` | 520×400 |
| User info | `http://localhost:4747/overlay/user` | 440×290 |
| Game info | `http://localhost:4747/overlay/game` | 560×320 |
| Game progress | `http://localhost:4747/overlay/progress` | 420×220 |
| Rich presence | `http://localhost:4747/overlay/presence` | 800×80 |
| Game art | `http://localhost:4747/overlay/media` | 400×400 |

## Updates

This edition updates itself from **this** repository (https://github.com/jayplex/cheevo-studio-only), not from the full Cheevo Studio:

- It checks once, shortly after the app starts — never in the middle of a stream. (Check for updates on the Setup tab works any time.) When a newer version is published, it downloads it, checks that every script compiles, installs it and restarts. You can see the installed version, check manually, update manually and turn automatic updates off on the **Setup** tab.
- It never touches your `config.json` (settings and API key), `media/`, `stream-labels/` or the start scripts. Every file it replaces is backed up in `.update-backup/<old version>/`.
- An automatic update waits until no alert has played for a minute. Overlays and the Cheevo Studio page reload by themselves, and unlocks earned during the restart still alert.
- Start the app with **start.bat** (Windows) or **start.sh** so it can restart itself after an update. If you run `node server.js` directly, the update still installs, but you restart it yourself.
- A folder that is a git checkout is left alone; update it with `git pull`.

To publish an update: raise `"version"` in `package.json`, then push to the `main` branch. The updater's source is `"cheevoUpdate"` in `package.json`.

## Game images: RetroAchievements or LaunchBox

By default, box art, title screens and icons come from the RetroAchievements website, so nothing needs setting up.

If you use [LaunchBox](https://www.launchbox-app.com/), open **Setup → Game images** and tick **Use LaunchBox images instead of the RetroAchievements website**. Cheevo Studio finds your LaunchBox folder automatically (or paste its location and press **Scan library**). It links the game you're playing to your library, first by ROM name and then by title. If it picks the wrong game, press **Wrong game? Change…** and choose the right one. Cheevo Studio only reads your LaunchBox folder and never changes anything in it.

## Themes

Open the **Themes** tab. Press ▶ Unlock or ▶ Mastery on a card to preview it with sound, then **Use theme**. You can replace your alert styles, add the theme's styles above yours, or keep yours, and restyle the overlays to match. Everything stays editable afterwards.

The themes are original designs inspired by retro genres and eras. They don't use any real game's characters, logos, names or music. Every font is bundled in `public/fonts` (SIL Open Font License / Apache 2.0, via Fontsource), so overlays look right even offline.

## Designing alerts

Open the **Alerts** tab and pick a style on the left. The preview runs the same code as the OBS overlay.

- **Pin on screen while editing** keeps the alert visible so you see every change instantly. **▶ Preview** plays it with its animation, and **Send test to OBS** plays it on the real overlay.
- **Rule:** the alert type, plus filters for achievement unlocks. Styles are checked top to bottom; use ▲▼ to change priority.
- **Text:** templates with tokens. Click a token to copy it. Examples: `{title}`, `{description}`, `{points}`, `{unlockRate}`, `{game}`, `{console}`, `{earned}/{total}`, `{percent}`, `{count}`, `{totalPoints}`, `{rank}`.
- **Custom animation & background remover:** upload a clip, press **✨ Auto-detect background** (or click the background in the *Original* pane), fine-tune it while watching the *Result* pane, and optionally **Bake to transparent WebM** (needs ffmpeg).
- **Export / Import** shares styles as JSON. Media files referenced by a style need to be copied into `media/` too.

## Stream labels

Files in `stream-labels/` are updated on every change:
`user/{name,rank,points,true-points,softcore-points,ratio}.txt`, `game/{title,console,developer,publisher,genre,released}.txt`, `progress/{achievements,points,true-points,percent,sets}.txt`, `focus/{title,description,points}.txt`, `recent/last-five.txt`, `last-alert/{title,description,points}.txt`, `rich-presence.txt`, plus a `data.json` in each folder.

## Notes

- The tracker polls every 30 s (fixed). It uses `API_GetUserRecentlyPlayedGames` and `API_GetUserRecentAchievements` each poll, reloads the game only when it changes (and every 5 min to resync), and backs off up to 5 min on errors. Be kind to RA's servers.
- **Bonus sets** use RetroAchievements' v2 API with the same Web API key. If v2 can't be reached, the main set is still tracked and the bonus sets are retried every 5 minutes. Turn it off with *Track bonus sets* in Setup.
- **Hardcore only** is on by default. Turn it off to alert on softcore unlocks too.
- The server listens only on this computer (127.0.0.1). Set `HOST=0.0.0.0` to use the overlays from a second streaming PC on your network.
- Sound in OBS: alerts play audio through the Browser Source. Tick *Control audio via OBS* to give them a mixer channel.
- A `config.json` copied over from the full Cheevo Studio works: the settings for features this edition doesn't have (Twitch, chat, chatbot, extras) are dropped when it loads.

## Testing without an account

```
node test/mock-ra.js
RA_BASE_URL=http://127.0.0.1:4800 RA_MEDIA_URL=http://127.0.0.1:4800 node server.js
curl -X POST "http://127.0.0.1:4800/mock/unlock?ids=1003,1004"
```

Use any username and key. Unlock all of 1003–1011 to see the beaten, mastery and batch alerts, and 2001–2003 for the bonus set and its mastery.
