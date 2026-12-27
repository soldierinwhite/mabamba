# Mabamba

A photo safari by canoe. Paddle through a papyrus swamp in Uganda and photograph twelve wild animals, from hippos and crowned cranes to a hidden shoebill.

**[Play it in your browser](https://soldierinwhite.github.io/mabamba/)**

![A shoebill, photographed in the game](docs/media/shoebill.jpg)

| | |
|---|---|
| ![Two sitatunga wading](docs/media/sitatunga.jpg) | ![A malachite kingfisher on a bent reed](docs/media/kingfisher.jpg) |

Everything you see and hear is made by code while the game loads: the animals, the plants, the sky, the water and the sound. There are no models, textures or recordings in this repository.

## Playing

Splashing scares the shy animals, so go slowly. Your guide, Nakato, gives hints. The trip saves itself in your browser after every photo.

The **Trips** page in the notebook starts a new game and saves, loads and deletes trips. It can also save a trip to a file, so you can carry on with it on another device.

| | Keyboard and mouse | Touch | Controller |
|---|---|---|---|
| Paddle and steer | W A S D | Left pad | Left stick |
| Paddle hard | Shift | | Right trigger |
| Look around | Mouse | Drag | Right stick |
| Raise the camera | Space, or hold right click | Camera button | A, or hold the left trigger |
| Zoom | Wheel | Slider, or pinch | LB and RB |
| Take the picture | Click | Big round button | A, or the right trigger |
| Lower the camera | Space | Arrow button | B |
| Ask for a hint | H | Speech bubble | X |
| Rest and let time pass | R | Clock | View |
| Open the notebook | J | Notebook button | Y or Menu |

A controller works in the browser too. Connect it and press a button.

### On an Android tablet

Open the game in Chrome, then choose **Add to Home screen** or **Install app** in Chrome's menu. It then opens full screen from its own icon. After it has loaded once, it also starts without a connection.

For a tablet without a browser there is also a small app, in `android/`, that opens the game and nothing else. With the Android SDK and a JDK installed, `python android/build.py` builds it. It needs the internet the first time it opens.

### On a television with Google TV

The same small app runs on Google TV and Android TV, with a game controller or, more simply, with the remote. Build it, turn on developer options and wireless debugging on the television, pair with `adb pair`, connect with `adb connect`, then run `adb install android/out/mabamba.apk`. Televisions have small graphics chips, so there the game draws a lighter version of the swamp. Choose another picture quality in the notebook if yours can do more. On a computer you can see that version by adding `?lite=1` to the address.

### From Steam, or on a television with Steam Link

`python windows/build.py` makes `windows/out/Mabamba.exe`, a small Windows program that opens the game full screen. Add it to Steam with **Games > Add a Non-Steam Game to My Library**. With Steam Link the computer then draws the picture and the television shows it. The page is drawn by Chrome, or by Edge if there is no Chrome, and trips are kept in `Saved Games\Mabamba`. The same script makes such a program for any other browser game: `python windows/build.py "Name" https://address icon.png`.

It needs WebGL 2 and Chrome 89 or newer. Picture quality is chosen for you and adjusts if the device struggles. You can change it on the title screen.

## Running it yourself

There is no build step. With Python installed:

```
python tools/serve.py
```

Then open http://localhost:8765/docs/index.html.

- `docs/` is the game, and what GitHub Pages serves.
- `CONTRACT.md` describes how the modules fit together, the triangle budgets and the testing tools.
- `tools/` holds the local server and the scripts that test the game in headless Chrome.

## The prompts behind it

The game was written by Claude Code. It began with this prompt:

> Make me a visually amazing game where I am on a canoe in a swamp in Uganda where the aim is to photograph a list of amazing animals, some harder to spot than others. A shoebill stork, an otter etc. Can you do this? Keep going until you are complete. You can do this, I believe in you!

Ten minutes later, while it was still working, came this one:

> Use the most excellent taste and make a product that really shows off all your amazing skills, while making sure it is performant on most personal computers

Later requests added the tablet version, saved trips and a calmer, richer soundscape.

## Credits

Made with [Claude Code](https://claude.com/claude-code). Drawn with [three.js](https://threejs.org) (MIT). Fonts from Google Fonts: Lemon, Kalam and Atkinson Hyperlegible Next.

Mabamba is a real wetland on Lake Victoria, known for its shoebills. The map in the game is invented.

## License

Copyright (C) 2026 soldierinwhite

Mabamba is free software: you can use, change and share it under the [GNU General Public License, version 3](LICENSE). It comes with no warranty.
