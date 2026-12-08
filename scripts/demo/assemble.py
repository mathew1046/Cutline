"""Compose a verified Playwright take locally with OpenMontage's FFmpeg runtime."""

import argparse
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys


HERE = Path(__file__).resolve().parent
OPENMONTAGE = Path(os.environ.get(
    "OPENMONTAGE_ROOT", "~/.config/opencode/skills/openmontage"
)).expanduser().resolve()
FPS = 30
WIDTH, HEIGHT = 1920, 1080
DELIVERY_PROMISE = {"promise_type": "screen_demo", "motion_required": True,
                    "source_required": True, "tone_mode": "raw", "quality_floor": "presentable"}


def command(*args, cwd=None):
    result = subprocess.run(args, cwd=cwd, capture_output=True, check=False)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors="replace")[-4000:])
    return result.stdout


def ffmpeg(*args, cwd=None):
    return command("ffmpeg", "-nostdin", "-v", "error", "-y", *args, cwd=cwd)


def probe(path):
    return json.loads(command("ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)))


def save_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def scan_marks(raw, take):
    viewport = take["viewport"]
    stream = next(s for s in probe(raw)["streams"] if s["codec_type"] == "video")
    if (stream["width"], stream["height"]) != (viewport["width"], viewport["height"]):
        raise RuntimeError("Playwright video dimensions differ from its declared viewport")
    # Read only the binary timing rail at 30 Hz. A marker must appear in two
    # successive frames, but its timestamp is the first frame in the pair.
    pixels = ffmpeg("-i", str(raw), "-vf",
                    f"crop=128:8:0:{viewport['height'] - 8},fps={FPS},format=gray",
                    "-c:v", "rawvideo", "-threads", "1", "-f", "rawvideo", "pipe:1")
    first = {}
    prev = 0
    for i in range(len(pixels) // 1024):
        offset = i * 1024 + 4 * 128 + 8
        bits = [v > 127 for v in pixels[offset:offset + 128:16]]
        code = sum(bit << j for j, bit in enumerate(reversed(bits[2:]))) if bits[:2] == [True, False] else 0
        if code and code == prev:
            first.setdefault(code, (i - 1) / FPS)
        prev = code
    missing = [m['name'] for m in take["marks"] if m["code"] not in first]
    if missing:
        raise RuntimeError(f"Missing burned-in timing marks: {', '.join(missing)}")
    times = {m["name"]: first[m["code"]] for m in take["marks"]}
    if list(times.values()) != sorted(set(times.values())):
        raise RuntimeError("Capture markers are not in chronological order")
    return times


def ass_time(seconds):
    h, rem = divmod(round(seconds * 100), 360_000)
    m, rem = divmod(rem, 6000)
    s, cs = divmod(rem, 100)
    return f"{h}:{m:02}:{s:02}.{cs:02}"


def frame_video(raw, framed, beats, times, take, model):
    # ASS is simple static text outside the app frame, not a recreation of the UI.
    # The app screen stays pixel-for-pixel; only the 8px timing rail is discarded.
    ass = [f"""[Script Info]
ScriptType: v4.00+
PlayResX: {WIDTH}
PlayResY: {HEIGHT}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Masthead,DejaVu Sans Mono,20,&H00B4DD83,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,1.6,0,1,0,0,7,0,0,0,1
Style: Mode,DejaVu Sans Mono,18,&H00E1E8DF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0.5,0,1,0,0,9,0,0,0,1
Style: Title,DejaVu Sans,32,&H00F5F5EE,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Detail,DejaVu Sans,23,&H00CCDAD3,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"""]

    def event(style, start, end, x, y, text):
        ass.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},{style},,0,0,0,,{{\\pos({x},{y})}}{text}")

    event("Masthead", times["start"], times["end"], 240, 17, "CUTLINE / PRODUCT WALKTHROUGH")
    mode_label = "FIXTURE DEMO  ·  NO LIVE MODEL CALLS" if take["mode"] == "fixture" else (
        f"LIVE / {model.upper()}  ·  PREVIEW AUDIO RE-SYNCED" if model else "LIVE DEMO  ·  PREVIEW AUDIO RE-SYNCED"
    )
    event("Mode", times["start"], times["end"], 1680, 18, mode_label)
    verdict = {"supported": "Supported", "partial": "Partial support", "unsupported": "Unsupported",
               "unverified": "Unverified"}.get(take["evidence"].get("titleSupport"))
    for i, beat in enumerate(beats):
        start = times[beat["mark"]]
        end = times[beats[i + 1]["mark"]] if i + 1 < len(beats) else times["end"]
        title = f"06 / Title review: {verdict}" if beat["mark"] == "review-result" and verdict else beat["title"]
        event("Title", start, end, 240, 966, title)
        event("Detail", start, end, 240, 1010, beat["caption"])

    framed.with_name("callouts.ass").write_text("\n".join(ass) + "\n", encoding="utf-8")
    filters = (f"crop=1440:900:0:0,fps={FPS},setsar=1,pad={WIDTH}:{HEIGHT}:240:54:color=0x101b1d,"
               "drawbox=x=238:y=52:w=1444:h=904:color=0x53736a:t=2,ass=callouts.ass")
    ffmpeg("-i", str(raw), "-an", "-vf", filters, "-c:v", "libx264", "-threads", "4",
           "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", str(framed), cwd=framed.parent)


def make_cuts(times):
    # Cut only long request waits (leave the actual click and the result). Never
    # speed up UI actions or previews that are later re-synced with source audio.
    spans = []
    left = times["start"]
    for request in ("pitches", "review", "topic"):
        a, b = times[f"{request}-request"], times[f"{request}-result"]
        if b - a > 2.4:
            spans.append((left, a + 1.4, f"Remove idle wait for {request}"))
            left = b - 0.2
    spans.append((left, times["end"], "End on the topic-only results"))
    return spans


def edited_time(t, spans):
    elapsed = 0.0
    for a, b, _ in spans:
        if a <= t <= b:
            return elapsed + t - a
        elapsed += b - a
    raise ValueError(f"Required event at {t:.2f}s was cut")


def load_registry():
    if not (OPENMONTAGE / "tools" / "tool_registry.py").is_file():
        raise ValueError(f"OpenMontage not found: {OPENMONTAGE}")
    sys.path.insert(0, str(OPENMONTAGE))
    from tools.tool_registry import registry

    registry.discover()
    return registry


def assembly(take_file, dest, review_only, model=None):
    take = json.loads(take_file.read_text(encoding="utf-8"))
    if take["version"] != 1 or take["mode"] not in {"fixture", "live"} or not take["evidence"]["copiedPackageVerified"]:
        raise ValueError("Expected a complete, verified Cutline capture.json")
    if model is not None and (take["mode"] != "live" or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,31}", model)):
        raise ValueError("--model must be a short model ID, and is only valid for a live take")
    raw = take_file.with_name(take["raw"])
    work = take_file.parent / "edit"
    work.mkdir(exist_ok=True)
    beats = json.loads((HERE / "timeline.json").read_text(encoding="utf-8"))
    times = scan_marks(raw, take)
    spans = make_cuts(times)
    duration = sum(b - a for a, b, _ in spans)
    if not 60 <= duration <= 120:
        raise ValueError(f"Requested proof is 60–120s; edit is {duration:.2f}s")
    registry = load_registry()

    def tool(name, inputs):
        provider = registry.get(name)
        if provider is None:
            raise RuntimeError(f"Missing OpenMontage registry tool: {name}")
        result = provider.execute(inputs)
        if not result.success:
            raise RuntimeError(f"{name}: {result.error}")
        return result.data

    review_keys = ("start", "sample", "pitches-result", "fog-playing", "radio-playing", "challenge",
                   "review-result", "apply", "copy", "topic-result")
    review_times = [times["review-request"] - 0.8 if key == "challenge" else times[key] + 1.5
                    for key in review_keys]
    if review_only:
        results = tool("frame_sampler", {"input_path": str(raw), "strategy": "timestamps",
                       "timestamps": review_times, "output_dir": str(work / "raw-review"), "format": "png"})
        save_json(work / "raw-review.json", {"timeline": beats, "keys": review_keys, "frames": results["frames"]})
        print(f"Assets for pre-render review: {work / 'raw-review.json'}")
        return

    # Registered tools are used for source audio mix, timeline composition and
    # frame sampling. There is no fallback to another render runtime.
    from schemas.artifacts import validate_artifact
    framed = work / "framed-capture.mp4"
    frame_video(raw, framed, beats, times, take, model)
    tracks = []
    audio_cues = []
    for preview in take["previews"]:
        label = preview["label"]
        source = take_file.with_name(preview["file"])
        start = edited_time(times[label + "-playing"], spans)
        limit = edited_time(times[label + "-done"], spans) - start
        length = min(limit, preview["sourceOut"] - preview["sourceIn"])
        if length <= 0:
            raise ValueError(f"{label} has no playable excerpt")
        has_audio = any(s["codec_type"] == "audio" for s in probe(source)["streams"])
        audio_cues.append({"preview": label, "start": start, "duration": length,
                           "audible": has_audio and preview["volume"] > 0})
        if has_audio and preview["volume"] > 0:
            clip = work / f"{label}-excerpt.wav"
            ffmpeg("-ss", str(preview["sourceIn"]), "-i", str(source), "-t", str(length),
                   "-map", "0:a:0", "-ar", "48000", "-ac", "2", str(clip))
            tracks.append({"path": str(clip), "role": "sfx", "start_seconds": start,
                           "volume": preview["volume"], "fade_in_seconds": 0.02, "fade_out_seconds": 0.08})

    mix = work / "preview-mix.wav"
    if tracks:
        mix_result = tool("audio_mixer", {"operation": "full_mix", "tracks": tracks, "normalize": False,
                                         "ducking": {"enabled": False}, "target_duration": duration + 0.25,
                                         "output_path": str(mix)})
    else:
        mix_result = None # Do not invent audio for silent media.

    assets = {"version": "1.0", "assets": [{"id": "capture", "path": str(framed), "type": "video",
             "source_tool": "playwright-recording + ffmpeg layout", "scene_id": "walkthrough",
             "provider": "local", "cost_usd": 0}]}
    edit = {"version": "1.0", "render_runtime": "ffmpeg", "renderer_family": "screen-demo",
            "cuts": [{"id": f"cut-{i + 1}", "source": "capture", "in_seconds": a, "out_seconds": b, "reason": why}
                     for i, (a, b, why) in enumerate(spans)],
            "metadata": {"compose_target": {"width": WIDTH, "height": HEIGHT, "fit": "pad"},
                         "proposal_render_runtime": "ffmpeg", "delivery_promise": DELIVERY_PROMISE}}
    validate_artifact("asset_manifest", assets)
    validate_artifact("edit_decisions", edit)
    save_json(work / "asset_manifest.json", assets)
    save_json(work / "edit_decisions.json", edit)
    save_json(work / "audio_cues.json", audio_cues)
    render = work / "rendered.mp4"
    result = tool("video_compose", {"operation": "render", "edit_decisions": edit,
                                   "asset_manifest": assets, "output_path": str(render),
                                   "codec": "libx264", "crf": 18, "preset": "fast",
                                   **({"audio_path": str(mix)} if tracks else {})})
    render_probe = probe(render)
    video = next(s for s in render_probe["streams"] if s["codec_type"] == "video")
    rendered_duration = float(render_probe["format"]["duration"])
    if not (video["codec_name"] == "h264" and (video["width"], video["height"]) == (WIDTH, HEIGHT)
            and 60 <= rendered_duration <= 120 and math.isclose(rendered_duration, duration, abs_tol=0.4)):
        raise RuntimeError(f"Unexpected render format or duration: {rendered_duration}s")
    for cue in audio_cues:
        if cue["audible"]:
            # Verify decoded signal in the same windows used for each cue.
            pcm = ffmpeg("-ss", str(cue["start"]), "-i", str(render), "-t", str(cue["duration"]),
                         "-map", "0:a:0", "-f", "s16le", "pipe:1")
            if not any(pcm):
                print(f"Review warning: {cue['preview']} has an audio stream but no signal in the shown excerpt")
    samples = [edited_time(t, spans) for t in review_times]
    frame_result = tool("frame_sampler", {"input_path": str(render), "strategy": "timestamps",
                                         "timestamps": samples, "output_dir": str(work / "frames"), "format": "png"})
    save_json(work / "verification.json", {"mode": take["mode"], "model_label": model,
               "routine": "OpenMontage screen-demo real_capture",
              "runtime": "ffmpeg", "duration": rendered_duration, "evidence": take["evidence"],
              "source_marks": times, "audio_cues": audio_cues, "audio_mix": mix_result,
              "openmontage_render": result, "probe": render_probe, "sampled_frames": frame_result,
              "manual_review": "Pending visual and audio playback inspection"})
    ffmpeg("-xerror", "-i", str(render), "-map", "0:v", "-map", "0:a?", "-f", "null", "-")
    dest.mkdir(parents=True, exist_ok=True)
    output_name = "cutline-proof.mp4" if take["mode"] == "fixture" else "cutline-proof-live.mp4"
    target = dest / output_name
    # This is a local delivery draft, never a publish operation.
    temp = work / "faststart.mp4"
    ffmpeg("-i", str(render), "-map", "0", "-c", "copy", "-movflags", "+faststart", str(temp))
    if target.exists():
        raise FileExistsError(f"Won't overwrite existing proof: {target}; choose --output-dir")
    # os.link is exclusive and avoids showing a partial MP4 during the copy.
    try:
        os.link(temp, target)
    except OSError:
        with target.open("xb") as f, temp.open("rb") as src:
            import shutil
            shutil.copyfileobj(src, f)
    print(f"{take['mode']} proof draft: {target} ({rendered_duration:.1f}s)")
    print(f"Inspect sampled frames and audio before presenting: {work / 'verification.json'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("take", type=Path, help="Path to a successful take's capture.json")
    parser.add_argument("--output-dir", type=Path, default=Path(os.environ.get(
        "CUTLINE_DEMO_OUTPUT_DIR", "/tmp/opencode/cutline-demo"
    )))
    parser.add_argument("--review-only", action="store_true", help="Sample raw capture frames without rendering")
    parser.add_argument("--model", help="Label a live take with the model ID configured on the recorded server")
    args = parser.parse_args()
    assembly(args.take.resolve(), args.output_dir.resolve(), args.review_only, args.model)
