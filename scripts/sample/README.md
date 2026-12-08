# The Last Ferry — Cutline sample

The 58-second fictional film was made for this demo. The picture is an original illustrated ferry and wheelhouse, composited with drifting fog, parallax and animated water. The horn, waves, receiver noise and other sound are synthesized by `sound.py`. The only voice is an original line spoken by Piper's `en_US-ljspeech-medium` voice, trained on the public-domain LJ Speech Dataset. No stock media, provider APIs, model weights or dataset recordings are included. The MP4 and WebP metadata identify the picture source and, where relevant, the broadcast text.

## Reproduce locally

Install FFmpeg with libx264, Liberation Sans and Liberation Mono fonts, and Python 3 with NumPy, SciPy, Pillow with WebP support, and `opencv-python-headless`. Get `en_US-ljspeech-medium.onnx` and `en_US-ljspeech-medium.onnx.json` from the Piper voice directory pinned below. No API key is needed.

https://huggingface.co/rhasspy/piper-voices/tree/7e394cbe8861b97c4b4bccbae60f2ce57dcd916f/en/en_US/ljspeech/medium

From the repository root, with both model files in the current directory (or use the full path after `-m`):

```sh
mkdir -p /tmp/opencode/cutline-ferry
printf '%s\n' 'Tuesday, November eighteenth. Crossing forecast: dense fog through dawn.' \
  | uvx --from piper-tts==1.9.0 piper -m en_US-ljspeech-medium.onnx \
      -f /tmp/opencode/cutline-ferry/radio-source.wav \
      --sentence-silence 0.2 --length-scale 1.05 --noise-scale 0 --noise-w-scale 0
TMPDIR=/tmp/opencode python3 scripts/sample/render.py \
  --voice-wav /tmp/opencode/cutline-ferry/radio-source.wav
```

The renderer publishes to `public/media/` by default; use `--out` to render elsewhere or `--stills-only` to regenerate just the three spoiler-free images. The first horn starts at 00:04.58, and the forecast starts at 00:42.14. The date on the logbook is Monday, 17 November.
