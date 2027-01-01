# Block World TV

Turn a laptop browser game into a living-room console: the laptop/TV shows the game, a phone becomes the controller, phone tilt or webcam head movement looks around, and keyboard still works at the same time.

![Demo gameplay on TV](docs/screenshots/tv.png)

![Short demo clip](docs/screenshots/gameplay.gif)

| Phone controller | Head-look | Gift a world |
|---|---|---|
| ![Phone controller](docs/screenshots/controller.png) | ![Head-look diagram](docs/screenshots/head-look.png) | ![Gift a world](docs/screenshots/gift-a-world.png) |

[Watch the short MP4 clip](docs/screenshots/gameplay.mp4) · Screenshots use a synthetic demo world only — no people or personal world data.

## Features
- Phone controller: joystick walk, Jump / Break / Place buttons, drag-look fallback
- Phone tilt-to-look over local HTTPS, centre recalibration, wake lock
- Webcam head-look: gentle peek assist, sensitivity slider, calibration, face-lost pause
- Keyboard + phone + head together; phone tilt look can pause while head-look is on
- World export/import: one `.blockworld.json` file with checksum, corrupt files rejected, backup before overwrite
- Python standard library server, no build step

## Privacy
- Home Wi-Fi only. Do not port-forward.
- Webcam processing is on-device; no frames are saved or uploaded by this code. A visible Camera ON indicator and preview are shown; Stop turns the camera off.
- World files and local HTTPS certificates are gitignored. Never commit them.
- Head-look model fallback may download a face-landmarker model once from a CDN; camera frames still stay local.

## How to play
1. Put a compatible single-file game at `game.html` in this folder (not included; see Licence note).
2. Mac/Linux: `bash start.sh` (creates a local self-signed HTTPS certificate once, starts the server, opens the TV page).
3. Import a world file if you have one, then Play.
4. Phone on the same Wi-Fi: open the printed `https://<laptop-ip>:8766/controller`, accept the own-laptop certificate warning once, tap Enable tilt-to-look and allow motion.
5. Optional head-look: on the TV page tap Enable head-look, allow camera, look at centre to calibrate, adjust sensitivity.

TV: Chrome Cast to a TV box works with some lag; a USB-C to HDMI cable is smoothest.

## Controls
| Input | Action |
|---|---|
| Phone joystick | Walk |
| Phone drag box / tilt | Look |
| Jump / Break / Place | Jump or fly up / break or swing / place block |
| Head left/right/up/down | Gentle look assist |
| Keyboard | Full original game controls, simultaneously |

## Tests
```bash
python3 test_v2.py
node test_world_transfer.js
```

## Limitations
One phone controller; tilt drifts (re-centre); head-look is an assist, not full steering; lighting/distance/sibling walk-by can pause it; self-signed HTTPS warning is expected only for your own laptop page.

## Licence
MIT for the code in this repo. Game HTML/assets you supply are not covered. Not affiliated with Minecraft or Mojang.

## Gift a world
Export your world to one `.blockworld.json` file, send it to a friend, they import and play your world. Friends can share/gift worlds across each other, checksum-verified, backup before overwrite.

## Why HTTPS warning?
Phone tilt and webcam need secure context. Local self-signed HTTPS gives that, browser warns because certificate is yours not public authority. Only proceed own Mac/localhost/LAN page you started, never banking/password sites.
Free, feel-good couch game. Limitations: one phone, local server, Cast lag, lighting/sibling head-look pause, game file supplied separately.
