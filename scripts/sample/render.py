"""Render the Cutline sample with NumPy, OpenCV, Pillow, SciPy and FFmpeg."""

import argparse
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.sax.saxutils import escape

sys.dont_write_bytecode = True

from PIL import Image

from picture import H, W, frame_at
from sound import DURATION, LINE, soundtrack


FPS = 24
TITLE = 'The Last Ferry'
ORIGIN = 'Original Cutline demo artwork: scripts/sample/picture.py and scripts/sample/render.py. No stock footage.'
ROOT = Path(__file__).resolve().parents[2]


def publish(temp, out):
    pending = out.with_name(f'.{out.name}.pending')
    shutil.copyfile(temp, pending)
    pending.replace(out)


def photo(t, file, note):
    description = escape(f'{ORIGIN} Scene time {t:.2f}s. {note}')
    xmp = f'''<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">{TITLE}</rdf:li></rdf:Alt></dc:title>
<dc:source>{escape(ORIGIN)}</dc:source>
<dc:description><rdf:Alt><rdf:li xml:lang="x-default">{description}</rdf:li></rdf:Alt></dc:description>
</rdf:Description></rdf:RDF></x:xmpmeta>'''
    Image.fromarray(frame_at(t)).save(file, 'WEBP', quality=90, method=6, xmp=xmp.encode())


def video(audio, file):
    command = [
        'ffmpeg', '-hide_banner', '-loglevel', 'warning', '-y', '-nostdin',
        '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', f'{W}x{H}', '-framerate', str(FPS), '-i', '-',
        '-i', str(audio), '-map', '0:v:0', '-map', '1:a:0', '-t', str(DURATION),
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
        '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '3.1', '-crf', '20',
        '-maxrate', '554k', '-bufsize', '900k', '-preset', 'medium', '-g', '24', '-keyint_min', '12', '-threads', '4',
        '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
        '-c:a', 'aac', '-b:a', '96k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart+use_metadata_tags',
        '-metadata', f'title={TITLE}', '-metadata', 'artist=Cutline demo production',
        '-metadata', f'comment={ORIGIN} Sound: scripts/sample/sound.py; Piper en_US-ljspeech-medium. Radio: {LINE}', str(file),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as ffmpeg:
        try:
            assert ffmpeg.stdin is not None
            for i in range(DURATION * FPS):
                ffmpeg.stdin.write(frame_at(i/FPS).tobytes())
                if i % (5*FPS) == 0:
                    print(f'Frame render {i/FPS:.0f}/{DURATION}s', flush=True)
        finally:
            ffmpeg.stdin.close()
        if ffmpeg.wait() != 0:
            raise subprocess.CalledProcessError(ffmpeg.returncode, command)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--voice-wav', type=Path, help='Local Piper WAV containing the original forecast line')
    parser.add_argument('--out', type=Path, default=ROOT / 'public/media')
    parser.add_argument('--stills-only', action='store_true')
    args = parser.parse_args()
    if not args.stills_only and (args.voice_wav is None or not args.voice_wav.is_file()):
        parser.error('provide the locally synthesized forecast via --voice-wav (see README.md)')
    args.out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='cutline-ferry-') as working:
        work = Path(working)
        for name, t, note in [
            ('last-ferry-poster.webp', 5.71, 'The Morrow crosses the fogbound harbor.'),
            ('ferry-fog.webp', 7.12, 'The Morrow crosses the fogbound harbor; foghorn and wind.'),
            ('ferry-radio.webp', 43.78, f'The marine weather receiver. Broadcast: {LINE}'),
        ]:
            photo(t, work/name, note)
            publish(work/name, args.out/name)
        if not args.stills_only:
            audio = work/'soundtrack.wav'
            temp = work/'last-ferry.mp4'
            soundtrack(args.voice_wav, audio)
            video(audio, temp)
            publish(temp, args.out/temp.name)


if __name__ == '__main__':
    main()
