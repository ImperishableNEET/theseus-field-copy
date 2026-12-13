# Theseus Field Copy

![Theseus Field Copy title screen over the lake, with a punt, a boathouse, and the credits Licensed by \[PLATFORM HOLDER\] and Filed by Torment Nexus, LLC](screenshots/title-lake-filing-credit.png)

**[Play Theseus Field Copy in your browser](https://imperishableneet.github.io/theseus-field-copy/)** · [Download the offline game](https://github.com/ImperishableNEET/theseus-field-copy/releases/latest/download/Theseus-Field-Copy.html) · [Download the cartridge](https://github.com/ImperishableNEET/theseus-field-copy/releases/latest/download/theseus.fc32)

See the [full release notes](RELEASE-NOTES.md) for the frontier, surveying, weather and FS32 port changes.

Open the downloaded HTML file in your browser to play offline. It includes the [Field Station 32 emulator](https://github.com/ImperishableNEET/field-station-32).

From the west landing you can just make out a chimney through the trees. Take the ferry and find the building it belongs to. The survey office wants three observations before you come home. How long you stay on the far bank is up to you.

In the current source build, **Desert** leads to an inland freight yard. Look for the red brake wheel. The twin incline tracks near the yard carry empty stone tubs up to the quarry. Random field start places the surveyor near a landmark in the current save. Asa keeps the lift, Edda has a load to deliver, and the road stays open to anyone who wants to walk farther.

## Field Station 32 and the N32

Theseus Field Copy is presented as a field build for **Field Station 32**, the development kit for a fictional mid-1990s video game console that would have been sold as the **N32**. The N stands for nothing in particular.

The surviving field copy carries a Torment Nexus, LLC filing credit. The platform holder is redacted.

A few other projects show what the machine can do. [Doom](https://imperishableneet.github.io/fs32-doom/) brings Freedoom to the indexed display with enhanced impact effects. [Quake](https://github.com/ImperishableNEET/fs32-quake) uses the same 4:3 scanout for its 3D world. The [Another World motion study](https://github.com/ImperishableNEET/fs32-another-world#original-motion-study) uses FS32 surface tags to reveal the landscape between foreground silhouettes. Browse the [Field Station 32 cartridge catalog](https://imperishableneet.github.io/field-station-32/) for more.

## In the field

![The surveyor in front of Copper Aqueduct with a rainbow over the salt basin](screenshots/copper-aqueduct.png)

| Water and uplands | Inhabited country |
| --- | --- |
| ![Water channels and a broad escarpment in the open tundra](screenshots/open-tundra.png) | ![A traveler by a lit yurt camp in the needle ridges, from a recent playtest](screenshots/frontier-camp-yurt.png) |
| ![Floating timber and a lily pad in the drowned wood](screenshots/drowned-wood.png) | ![A mounted surveyor by the landing on the frozen shallows](screenshots/frozen-drowned-wood.png) |

| Survey notebook | Detailed weather readings |
| --- | --- |
| ![Two water-level readings taken on different days at Umber Ice Weir ford](screenshots/field-notebook.png) | ![Air temperature, wind, humidity, pressure, air quality, cloud and visibility readings](screenshots/weather-readings.png) |

## Run from source

Serve this folder with any static web server. With Python installed, run the following in the repository and open http://127.0.0.1:8000/ in a WebGL-capable browser.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

To boot the production N32 cartridge, serve this folder over HTTP and open [Field Station 32](emulator.html). It boots `theseus.n32` on the 33.8688 MHz MIPS I guest. The boot loop, input relay, movement and braking, director RNG, quarry headgate and tale recorder run on that CPU. The development link supplies the browser scene SDK for sensing, drawing, sound, text and save storage.

For offline play, run `python -B machine/build_portable.py "Theseus Field Copy.html"` and open the resulting file. Packaging the checked-in cartridge requires Python. To recompile the C firmware, pass `--zig` with a path to Zig 0.13.0. The `--headgate` shortcut starts at the quarry crank with a separate save. Append `#licenses` to the portable file URL for license notices. The release links above lead to the published build. The production frame budget is 564,480 guest cycles per vertical blank.

The surveyor starts with a working compass on every route. Move with WASD or the arrow keys. Running is the default. Hold Shift to walk with the shield raised. Hold W and S together to plant your facing, then A/D to sidestep or A/D + X to sidehop. Space takes the nearby interaction or rolls in open ground. Left click swings the sword. E is dedicated to interaction. I uses the item assigned in Pause. Tap V to look around from eye level, steer the view with the movement keys, and tap V again to return. Middle click or Z toggles target lock. Pause → Mouse controls lets you swap middle and right click and choose Hold or Toggle independently for shield and lock. The game remembers these choices. X is a dedicated evade shortcut. While shielding or locked on, evading with sideways input side-jumps and evading with backward or neutral input backflips. Release evade within 80 ms for a short side or backward hop. A fresh guard press with directional input on the descent of a short hop carries the landing into a slide. Hold right click or F to raise the shield and keep your facing. A left click during guard lowers the shield for the swing. Keep guard held to raise it again. In open ground, WASD turns the hero toward travel. Open **Pause → Camera settings** to toggle camera follow or adjust the controller follow sensitivity with Left and Right. Sensitivity is saved automatically. Q/R can turn the view manually. With the shield raised and feet planted, tap Q or R to pivot 3.75 degrees per press. Z switches to target-relative strafing and evasions. C recenters the view and M opens the field map. Escape pauses. In Pause, choose **Screen format** to switch between the default 4:3 picture and widescreen. The browser remembers your choice. Progress is saved in this browser. Resting at the tally bench or sharing a meal at the receiving shed sets your next inland starting point.

Inland, **Pause → Weather readings** shows the wind, relative humidity, pressure, air quality the Celsius/Fahrenheit setting and an optional biome readout. **Pause → Weather trainer → Set date and time** lets you test a specific season or time of day. The game calendar starts on 21 November 1994.

## Host on Netlify

Import this repository in Netlify and select the main branch. The included configuration builds the portable game as `dist/index.html`. The site root boots the emulator, and `/#licenses` opens the bundled notices. For a manual deploy, upload the built `dist` folder.

## Credits and licensing

Theseus Field Copy is an independently made game for a fictional console. This project was developed with AI assistance. The wooded horizon and the inlet painting shared by the title and ferry crossing are generated artwork. The game constructs the surveyor, scenery and boatman's voice at runtime. The soundtrack uses original music played with credited instrument recordings.

Theseus Field Copy has no project-wide open-source license. The bundled Field Station 32 emulator is [MIT-licensed](LICENSE-FS32). The rendering engine, optional script interpreter, parser and fonts retain their respective licenses. See [third-party notices](THIRD-PARTY.md).
