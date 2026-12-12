"""Pack the recorded Theseus score instruments from pinned CC0 WAVs."""
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import gettempdir
from urllib.parse import quote
from urllib.request import urlopen

import numpy as np

VCSL = ("sgossner/VCSL", "c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e")
LYRE = ("sfzinstruments/Karoryfer.HorsePulse", "6f4749d54512d762098ca726a3cbd13444562904")
DRUM = ("sfzinstruments/karoryfer.gogodze-phu-vol-i", "7452f62060cd3a468c78bc361d96a4dfb30879c9")
RATE = 16000
CACHE = Path(gettempdir()) / "fs32-score-wav"
ROOT = Path(__file__).resolve().parents[1]
RECORDINGS = [
    ("wire", VCSL, "Chordophones/Zithers/Dan Tranh/Normal", 1.0, [
        (123.5, "B1_mf_1.wav"), (155.6, "D#2_mf_1.wav"), (283.2, "C#3_mf_1.wav"),
        (367.7, "F#3_mf_1.wav"), (551.8, "C#4_mf_1.wav"), (832.5, "G#4_mf_1.wav")]),
    ("tine", VCSL, "Idiophones/Plucked Idiophones/Mbira dzaVadzimu Nyamaropa, Zimbabwe, Low B", 1.0, [
        (164.8, "MBira4_pluck_Main_E2_10_50_100_rr3.wav"), (331.5, "MBira4_pluck_Main_E3_9_50_100_rr4.wav"),
        (500, "MBira4_pluck_Main_B3_16_50_100_rr2.wav"), (663, "MBira4_pluck_Main_E4_19_50_100_rr2.wav")]),
    ("bow", VCSL, "Chordophones/Zithers/Psaltery, Bowed and Plucked/LongBow", 1.4, [
        (466.1, "BowedPsaltery_A#3_Main_LongBow_rr2.wav"), (585, "BowedPsaltery_D4_Main_LongBow_rr1.wav"),
        (830.4, "BowedPsaltery_G#4_Main_LongBow_rr1.wav")]),
    ("reed", VCSL, "Aerophones/Free Aerophones/Harmonica-Hohner-Super64/Sustains/Normal", .95, [
        (130.8, "Hohner-Super64_Normal _C2.wav"), (196, "Hohner-Super64_Normal _G2.wav"),
        (261.9, "Hohner-Super64_Normal _C3.wav"), (392.1, "Hohner-Super64_Normal _G3.wav"),
        (523.4, "Hohner-Super64_Normal _C4.wav")]),
    ("pipe", VCSL, "Aerophones/Edge-blown Aerophones/Baroque Alto Recorder/Sustain", 3.2, [
        (350.1, "AltRecorder_Sus_F3_rr1_Main.wav"), (524.9, "AltRecorder_Sus_C4_rr1_Main.wav"),
        (659.7, "AltRecorder_Sus_E4_rr1_Main.wav")]),
    ("glass", VCSL, "Idiophones/Friction Idiophones/Wine Glasses/Sustains/Fast", 1.5, [
        (632.2, "glass1_D#4_Fast_1_main.wav"), (735.8, "glass2_F#4_Fast_1_Main.wav"),
        (963.9, "glass3_A#4_Fast_1_Main.wav")]),
    ("bronze", VCSL, "Idiophones/Struck Idiophones/Gong 1", 1.3, [
        (196, "gong_mf.wav")]),
    ("block", VCSL, "Idiophones/Struck Idiophones/Woodblock", .32, [
        (196, "wood_click2_mp.wav")]),
    ("gut", LYRE, "Samples/f", .8, [
        (73.42, "d3_f_rr1.wav"), (110, "a3_f_rr1.wav"), (130.8, "c4_f_rr1.wav"),
        (164.8, "e4_f_rr1.wav")]),
    ("clinker", DRUM, "Samples/bobobo", .48, [
        (196, "bobobo_tenor_l_vl3_rr1.wav")]),
    ("heel", DRUM, "Samples/bobobo", .32, [
        (142, "bobobo_bass_vl3_rr1.wav")]),
    ("husk", DRUM, "Samples/bobobo", .26, [
        (202, "bobobo_treble_s_vl3_rr1.wav")]),
]
CANDIDATES = [
    ("compare-kenya-tine", VCSL, "Idiophones/Plucked Idiophones/Kalimba, Kenya", 1.0, [
        (246.9, "Mbira6_Normal_MainSpirit_B3_k12_vl3_rr2.wav")]),
    ("compare-soft-glock", VCSL, "Idiophones/Struck Idiophones/Glockenspiel", 1.0, [
        (392, "glock_soft_G4_01.wav")]),
    ("compare-copper-chime", VCSL, "Idiophones/Struck Idiophones/Tubular Bells 1", 1.3, [
        (130.8, "chimes_C3_f_rr1.wav")]),
    ("compare-wood-hard", VCSL, "Idiophones/Struck Idiophones/Woodblock", .32, [
        (196, "wood_click_f_rr1.wav")]),
]


def convert(item):
    role, library, folder, duration, root, name = item
    repo, revision = library
    path = folder + "/" + name
    source = CACHE / (revision + "-" + hashlib.sha256(path.encode()).hexdigest()[:12] + ".wav")
    if not source.is_file():
        url = f"https://raw.githubusercontent.com/{repo}/{revision}/{quote(path)}"
        with urlopen(url, timeout=35) as response:
            data = response.read()
        if data[:4] != b"RIFF":
            raise ValueError(url)
        source.write_bytes(data)
    out = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(source), "-ac", "1", "-ar", str(RATE),
        "-t", str(duration+.7), "-af", "highpass=f=28", "-f", "f32le", "-"
    ])
    samples = np.frombuffer(out, dtype="<f4")
    onset = int(np.flatnonzero(np.abs(samples) >= np.max(np.abs(samples))*.009)[0])
    samples = samples[max(0,onset-48):max(0,onset-48)+round(RATE*duration)].copy()
    samples *= min(8, .76 / np.max(np.abs(samples)))
    fade = min(len(samples),round(RATE * (.016 if duration<.5 else .07)))
    samples[-fade:] *= np.linspace(1,0,fade)
    samples[:8] *= np.linspace(0,1,8)
    signal=samples[:2400]
    if len(signal)>100:
        power=np.abs(np.fft.rfft(signal*np.hanning(len(signal))))**2
        frequencies=np.fft.rfftfreq(len(signal),1/RATE)
        centroid=round(np.dot(power,frequencies)/power.sum())
        body=round(20*np.log10(max(1e-8,np.std(samples[2400:4800]))) if len(samples)>2650 else -99,1)
        print(f"{role:20s} {name:48s} attack centroid {centroid:4d} Hz, body {body:5.1f} dB")
    log=np.sign(samples)*np.log1p(np.abs(samples)*255)/np.log(256)
    return role,[root,base64.b64encode(np.round(log*127).astype(np.int8)).decode()]


def main():
    groups={}
    CACHE.mkdir(exist_ok=True)
    items=[(role,library,folder,duration,root,name)
           for role,library,folder,duration,sounds in RECORDINGS+CANDIDATES for root,name in sounds]
    with ThreadPoolExecutor(max_workers=8) as pool:
        for role,item in pool.map(convert,items):
            if not role.startswith("compare-"):
                groups.setdefault(role,[]).append(item)
    text="// Generated by machine/build-score-bank.py from CC0 recordings.\nconst fieldScoreSamples="+json.dumps(groups,separators=(",",":"))+";\n"
    (ROOT/"field-score-samples.js").write_text(text,encoding="ascii")


if __name__ == "__main__":
    main()
