# Theseus Field Copy

![Theseus Field Copy title screen over the lake, with a punt in the foreground and the boathouse across the water](screenshots/title-lake.png)

**[Download and play Theseus Field Copy](https://github.com/ImperishableNEET/theseus-field-copy/releases/download/field-copy-043/Theseus-Field-Copy.html)**. Open the downloaded HTML file in your browser. The game and emulator play offline.

From the west landing you can just make out a chimney through the trees. Take the ferry and find the building it belongs to. The survey office wants three observations before you come home. How long you stay on the far bank is up to you.

## Run from source

Serve this folder with any static web server. With Python installed, run the following in the repository and open http://127.0.0.1:8000/ in a WebGL-capable browser.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

To boot the cartridge on its development kit, open [Field Station 32](emulator.html) on the same server. It boots the supplied `theseus.fc32` and renders the game in software. For offline play, run `python -B machine/build_portable.py "Theseus Field Copy.html"` here, then double-click the resulting HTML file. Building requires Python and Node.js. Playing the portable requires only a browser. Append `#licenses` to the portable file URL to read its third-party notices offline. See the [machine reference](machine/MACHINE.md) for the cartridge format and rendering options.

Move with WASD or the arrow keys. Shift runs, E interacts, Space swings the sword and F raises the shield. Outdoors, Q and R turn the camera, C faces ahead and M opens the map. Escape pauses. In Pause, choose **Screen format** to switch between the default 4:3 picture and widescreen. The browser remembers your choice. Progress is saved in this browser.

## Host on Netlify

Import this repository in Netlify and select the main branch. The included configuration builds the portable game as `dist/index.html`. The site root boots the emulator, and `/#licenses` opens the bundled notices. For a manual deploy, upload the built `dist` folder.

## Credits and licensing

Theseus Field Copy is an independently made game for a fictional console. This project was developed with AI assistance. The wooded horizon and the inlet painting shared by the title and ferry crossing are generated artwork. The game constructs the surveyor, scenery, instrument samples and boatman's voice at runtime.

No project-wide open-source license has been granted. The bundled rendering engine, optional script interpreter, parser and fonts retain their respective licenses. See [third-party notices](THIRD-PARTY.md).
