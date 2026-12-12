# Third-party notices

| Distribution file | Source | License |
| --- | --- | --- |
| three.min.js | [three.js r160](https://github.com/mrdoob/three.js/tree/r160) | [MIT](three-LICENSE.txt) |
| machine/vendor/sval-0.6.12.js | [Sval 0.6.12, UMD distribution](https://github.com/Siubaak/sval) | [MIT](machine/vendor/Sval-LICENSE.txt) |
| Parser bundled in Sval | [Acorn 8.14.1](https://github.com/acornjs/acorn) | [MIT](machine/vendor/Acorn-LICENSE.txt) |
| lettering/Register.woff | [Alegreya Sans](https://github.com/google/fonts/tree/main/ofl/alegreyasans) | [SIL OFL 1.1](lettering/alegreyasans-OFL.txt) |
| lettering/Survey.woff | [Spectral](https://github.com/google/fonts/tree/main/ofl/spectral) | [SIL OFL 1.1](lettering/spectral-OFL.txt) |
| lettering/Development.woff and lettering/ChartGothic.woff | [BIZ UDPGothic](https://github.com/google/fonts/tree/main/ofl/bizudpgothic) | [SIL OFL 1.1](lettering/bizudpgothic-OFL.txt) |
| lettering/SurveyJP.woff | [Kaisei Tokumin](https://github.com/google/fonts/tree/main/ofl/kaiseitokumin) | [SIL OFL 1.1](lettering/kaiseitokumin-OFL.txt) |

The bundled fonts are project-specific, renamed subsets. Copyright notices and full license terms accompany each font.

The Development subset additionally carries the upstream embedded notice “Copyright 2022 The BIZ UDGothic Project Authors (https://github.com/googlefonts/morisawa-biz-ud-gothic)”.


## Recorded sound bank

The cartridge embeds trimmed, mono, 16 kHz edits. The score, playback patterns, and arrangements are original to this project.

- Joseph Sardin, BigSoundBank: [Squeaky wheelbarrow #2](https://bigsoundbank.com/squeaky-wheelbarrow-2-s2517.html) and [Manual chain hoist, mounted](https://bigsoundbank.com/manual-chain-hoist-mounted-s1133.html). Each recording is released under CC0.
- Versilian Studios, [Versilian Community Sample Library](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e), CC0. The following WAV recordings supplied the pitched and struck samples:
  - [BowedPsaltery_C4_Main_Pluck_rr1.wav](https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/Chordophones/Zithers/Psaltery%2C%20Bowed%20and%20Plucked/Pluck/BowedPsaltery_C4_Main_Pluck_rr1.wav)
  - [BowedPsaltery_C4_Main_LongBow_rr1.wav](https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/Chordophones/Zithers/Psaltery%2C%20Bowed%20and%20Plucked/LongBow/BowedPsaltery_C4_Main_LongBow_rr1.wav)
  - [BrakeDrum1_Hammer_v1_rr1_Mid.wav](https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/Idiophones/Struck%20Idiophones/Brake%20Drum/BrakeDrum1_Hammer_v1_rr1_Mid.wav)
  - [glass1_D#4_Slow_1_Main.wav](https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/Idiophones/Friction%20Idiophones/Wine%20Glasses/Sustains/Slow/glass1_D%234_Slow_1_Main.wav)
- NPS/Peter Comley, [Soundscape – Geyser Hill](https://www.nps.gov/media/video/view.htm?id=66BACF90-155D-451F-67D6755DFF7B30E0). Public-domain field recording, edited into a short circulating-water loop.

- U.S. Department of Agriculture, [Henry Browne, Farmer (1942)](https://citizen-dj.labs.loc.gov/loc-national-screening-room/remix/?itemId=2020600701&itemStart=368000). Public-domain film soundtrack. The creature wind-up uses a filtered, reversed, slowed excerpt at 06:25.655 and a transient at 06:31.214 adds the initial tick to a blade striking stone. Both come from the [Prelinger Archives transfer](https://archive.org/details/HenryBro1942).

### Recorded score instruments

The score uses a plucked Vietnamese đàn tranh, Zimbabwean mbira dza vadzimu,
bowed psaltery, chromatic harmonica, alto recorder, rubbed wineglasses, gong,
and a woodblock from [Versilian Community Sample Library](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e) (CC0).
The bass tagelharpa is from [Horse Pulse](https://github.com/sfzinstruments/Karoryfer.HorsePulse/tree/6f4749d54512d762098ca726a3cbd13444562904).
The bass, tenor, and treble bobobo hits are from [Gogodze Phu Vol I](https://github.com/sfzinstruments/karoryfer.gogodze-phu-vol-i/tree/7452f62060cd3a468c78bc361d96a4dfb30879c9).
Both Karoryfer banks are [dedicated to the public domain under CC0](https://shop.karoryfer.com/pages/free-samples).

The palette keeps contrasting attacks for different parts. For example, the
measured B-register onset centroid was about 845 Hz for the Zimbabwean mbira
and 530 Hz for the Kenyan kalimba candidate. Rubbed glass had a gentler onset
than the soft glockenspiel candidate, while gong gave the low accent a darker
center than tubular chimes. The recorder and harmonica remain separate so the
air melody and the sustained reed parts have different attacks. These are
original Theseus phrases played with recorded instruments.

`python -B machine/build-score-bank.py` rebuilds the mono, 16 kHz logarithmic
sample bank from the pinned WAVs listed in the script.

### Field equipment and quarry recordings

The following creator-released CC0 recordings were trimmed, mixed to mono and encoded at 16 kHz for the cartridge.

- Foxfire-, [Sword Draw - Fast and Low](https://freesound.org/people/Foxfire-/sounds/844255/), 0.145–0.525 s of the HQ preview, for blade charge.
- Brian MacIntosh, [Metal Impact Sounds](https://opengameart.org/content/metal-impact-sounds), 0.000–0.365 s of thud3.wav, for shield impacts.
- ThabzMalik, [metal gate recording](https://freesound.org/people/ThabzMalik/sounds/767058/), 3.32–5.40 s of the HQ preview, for moving gate hardware.
- martian, [heavy trolley recording](https://freesound.org/people/martian/sounds/216605/), 0.20–5.95 s of the HQ preview, for a loaded quarry cart passing nearby.

### Ferry and waterworks

The Freesound recordings below are creator-released under CC0. Their source times refer to the public high-quality previews.

- kyles, [ratchet pulley winch](https://freesound.org/people/kyles/sounds/454148/), 2.06–3.32 s, for the drain wheel and lift crank.
- eardeer, [water running through a pipe](https://freesound.org/people/eardeer/sounds/443868/), 0.02–2.73 s, for the intake drawdown.
- Brooks Hubbard IV, U.S. Army Corps of Engineers, Kansas City District, [Perry Lake floodwater release](https://www.dvidshub.net/video/684107/corps-engineers-release-water-perry-lake-flood-pool-has-reached-capacity), 51.45–52.39 s from the DVIDS video, for the end of the drawdown. DVIDS marks the recording public domain.
- EpicWizard, [Water Paddle med 010](https://freesound.org/people/EpicWizard/sounds/316593/), 0.00–1.60 s, for the ferryman's pole.
- SilentStrikeZ, [wood creak](https://freesound.org/people/SilentStrikeZ/sounds/389645/), 3.18–4.30 s, for the ferry meeting the landing.
- loganzsound, [Concrete Breaks Several Denoised](https://freesound.org/people/loganzsound/sounds/843339/), 3.12–3.92 s, for loose quarry cargo.

### Traversal recordings

Each uploader marked their recording [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The game uses short excerpts from their Freesound HQ previews, filtered, trimmed, faded and peak-normalized before encoding at 16 kHz mono. Times are seconds from the start of the decoded preview.

| Game cue | Creator and source | Excerpts |
| --- | --- | --- |
| Boots on sand | RNAn_SoundDesign, [sand_footsteps](https://freesound.org/people/RNAn_SoundDesign/sounds/725875/) | 2.625–2.995, 5.625–5.902, 6.793–7.165 |
| Boots on dry grass | Yin_Yang_Jake007, [Walking on Dried Grass.mp3](https://freesound.org/people/Yin_Yang_Jake007/sounds/435361/) | 2.858–3.140, 7.145–7.457, 11.480–11.980 |
| Boots on exposed stone | Fission9, [Hiking Boot Footsteps on Stone](https://freesound.org/people/Fission9/sounds/521590/) | 0.090–0.286, 0.680–0.848, 2.391–2.600 |
| Wading steps | ChristopherJngs, [Splashing Footsteps Shallow Water](https://freesound.org/people/ChristopherJngs/sounds/861369/) | 0.728–1.095, 1.250–1.635, 5.700–6.082 |
| Boots on timber | Vrymaa, [Footsteps Boots - Hardwood, walk](https://freesound.org/people/Vrymaa/sounds/734600/) | 2.431–2.749, 3.665–3.928, 4.263–4.519 |
| Coat during evasive movement | jtnewlin13, [Leather Jacket Wooshes](https://freesound.org/people/jtnewlin13/sounds/349863/) | 2.225–2.585, 13.650–14.011 |
| Reed brush | TheSupremeMuffinPooter, [Dry Grass Rustle.wav](https://freesound.org/people/TheSupremeMuffinPooter/sounds/525268/) | 5.125–5.488, 7.419–7.844, 2.775–3.126 |
| Severed reed | LiezelDippenaar, [Garden sheers cutting branches.wav](https://freesound.org/people/LiezelDippenaar/sounds/707531/) | 0.380–0.529, 3.553–3.817 |
| Shield strap taking or releasing tension | Vrymaa, [Belt buckle - Leather jacket](https://freesound.org/people/Vrymaa/sounds/734599/) | 1.383–1.663, 4.580–4.815 |
| Sole scuff on loose ground | oscaraudiogeek, [Boot scuffle small rocks](https://freesound.org/people/oscaraudiogeek/sounds/328935/) | 0.620–0.985, 3.034–3.485, 7.530–8.010 |
| Sole scuff on exposed stone | LPA134, [Shoes scrapes on concrete](https://freesound.org/people/LPA134/sounds/329514/) | 0.475–0.710, 4.514–4.838, 5.905–6.145 |
