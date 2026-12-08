"""Record the proposed OpenMontage screen-demo plan, without approving it."""

import json

from assemble import HERE, OPENMONTAGE, load_registry, save_json


def main():
    registry = load_registry()
    from lib.checkpoint import init_project, read_checkpoint, write_checkpoint

    runtimes = registry.get("video_compose").get_info()["render_engines"]
    availability = {name: registry.get(name).get_status().value for name in (
        "screen_recorder", "video_compose", "audio_mixer", "frame_sampler",
    )}
    if not runtimes["ffmpeg"] or any(status != "available" for status in availability.values()):
        raise RuntimeError(f"Local screen-demo preflight failed: {runtimes}, {availability}")

    project_id = "cutline-proof"
    projects = OPENMONTAGE / "projects"
    project = projects / project_id
    if read_checkpoint(projects, project_id, "idea") is not None:
        print(f"Existing checkpoint left unchanged: {project / 'checkpoint_idea.json'}")
        return
    init_project(project_id, title="Cutline fixture walkthrough", pipeline_type="screen-demo", pipeline_dir=projects)
    brief = {
        "version": "1.0",
        "title": "Cutline: From footage to upload package",
        "hook": "Turn a sample brief into three pitches, then check a title that promises too much.",
        "key_points": ["Load the bundled ferry sample and generate three pitches.",
                       "Play the distinct fog and radio openings in the app.",
                       "Check ‘A Ferry That Travels Through Time’, apply the rewrite and copy the package.",
                       "Generate three pitches from a topic without footage."],
        "tone": "Direct and evidence-led",
        "style": "Real browser capture in a minimal ink matte with timed editorial labels outside the UI",
        "target_platform": "generic", "target_duration_seconds": 75,
        "reference_material": [str(HERE.parent.parent / "public" / "media" / "last-ferry.mp4")],
        "metadata": {
            "production_mode": "real_capture", "render_runtime": "ffmpeg", "renderer_family": "screen-demo",
            "capture_tool": "Playwright Chromium recordVideo (headless)", "fixture_mode": True,
            "audio": "No voiceover or soundtrack. Resync the bundled source audio at observed playback marks.",
            "disclosure": "Fixture demo · no live model calls", "budget_usd": 0,
            "has_voiceover": False, "raw_capture_status": "Pending integrated app and approval",
            "sample_timing": str(HERE / "timeline.json"),
        },
    }
    decision_log = {"version": "1.0", "project_id": project_id, "decisions": [
        {"decision_id": "cutline-mode", "stage": "idea", "category": "pipeline_selection",
         "subject": "Literal app proof", "options_considered": [
             {"option_id": "real_capture", "label": "Playwright browser capture", "score": 1,
              "reason": "Shows real clicks, editor state, preview playback and clipboard behavior."},
             {"option_id": "synthetic_terminal", "label": "Synthetic UI or terminal", "score": 0,
              "reason": "Recreating the UI is not proof of the workflow."}],
         "selected": "real_capture", "reason": "A browser recording is the proof, not an approximation."},
        {"decision_id": "cutline-runtime", "stage": "idea", "category": "render_runtime_selection",
         "subject": "Local 1080p editor and audio composition", "options_considered": [
             {"option_id": "ffmpeg", "label": "Local FFmpeg", "score": 1,
              "reason": "Supports actual footage, fixed callouts, wait cuts and two original audio cues."},
             {"option_id": "remotion", "label": "Remotion", "score": 0.2 if runtimes["remotion"] else 0,
              "reason": "Useful for animated overlays; no animation is needed for literal proof."},
             {"option_id": "hyperframes", "label": "HyperFrames", "score": 0.2 if runtimes["hyperframes"] else 0,
              "reason": "HTML composition is better suited to synthetic UI or kinetic graphics."}],
         "selected": "ffmpeg", "reason": "Lowest complexity without sacrificing evidence or text legibility."},
        {"decision_id": "cutline-model", "stage": "idea", "category": "budget_tradeoff",
         "subject": "Source of model results", "options_considered": [
             {"option_id": "fixture", "label": "Local Responses fixture", "score": 1,
              "reason": "Canned model outputs and genuine playback/UI; zero cost."},
             {"option_id": "live", "label": "Live Responses API", "score": 0,
              "reason": "No configured key and no authorization for spend."}],
         "selected": "fixture", "reason": "Demonstrate product behavior and label the fallback explicitly."},
    ]}
    write_checkpoint(projects, project_id, "idea", "in_progress", {}, pipeline_type="screen-demo")
    path = write_checkpoint(projects, project_id, "idea", "awaiting_human",
                            {"brief": brief, "decision_log": decision_log}, pipeline_type="screen-demo",
                            cost_snapshot={"total_spent_usd": 0, "total_reserved_usd": 0, "budget_remaining_usd": 0})
    save_json(project / "artifacts" / "brief.json", brief)
    save_json(project / "artifacts" / "planned_callouts.json", json.loads((HERE / "timeline.json").read_text()))
    save_json(project / "artifacts" / "preflight.json", {"tools": availability, "runtimes": runtimes})
    print(f"Cutline plan is awaiting approval: {path}")


if __name__ == "__main__":
    main()
