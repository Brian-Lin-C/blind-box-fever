import json
from pathlib import Path
from batch_gen import run_batch, upload_ref

ROOT = Path(__file__).resolve().parent.parent
series_list = json.loads((ROOT / "src/game/creatures.json").read_text(encoding="utf-8"))

anchors = {}
ref_urls = {}
for sid in ["forest", "magma", "ocean", "astral"]:
    p = ROOT / f"art_raw/anchors/anchor_{sid}.png"
    anchors[sid] = str(p)
    print(f"Uploading anchor {sid}...", flush=True)
    url = upload_ref(str(p))
    ref_urls[sid] = url
    print(f"  -> {url}", flush=True)

style = (
    "premium fantasy collectible card illustration, Studio Ghibli meets modern fantasy TCG art style, "
    "polished digital painting, soft painterly brushwork, vibrant rich colors, glowing rim light, "
    "full body centered portrait with comfortable margin around subject, clean atmospheric background, "
    "NO text, NO letters, NO numbers, NO card frame, NO border, NO watermark"
)

jobs = []
for s in series_list:
    sid = s["id"]
    tone = s["bgTone"]
    for c in s["creatures"]:
        out_path = ROOT / f"art_raw/creatures/{c['id']}.png"
        if c["rarity"] == "SSR":
            # Use anchor directly, copy to creature path for uniformity
            out_path.parent.mkdir(parents=True, exist_ok=True)
            if not out_path.exists():
                out_path.write_bytes(Path(anchors[sid]).read_bytes())
            continue
        prompt = (
            f"Subject to draw: {c['artSubject']}. "
            f"IMPORTANT: Draw ONLY the subject described above (do NOT copy the animal species of the reference image; "
            f"use the reference image ONLY for painterly art style, rendering quality, color harmony and lighting mood). "
            f"Background: {tone}. {style}"
        )
        jobs.append({
            "name": c["id"],
            "size": "1024x1536",
            "output": str(out_path),
            "refs": [ref_urls[sid]],
            "description": prompt,
        })

(ROOT / "scripts/jobs_creatures.json").write_text(json.dumps(jobs, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Total creature jobs: {len(jobs)}", flush=True)
run_batch(jobs, batch_size=15)
