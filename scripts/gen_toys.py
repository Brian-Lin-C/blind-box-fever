import json
from pathlib import Path
from batch_gen import run_batch, upload_ref

ROOT = Path(__file__).resolve().parent.parent
series_list = json.loads((ROOT / "src/game/toys.json").read_text(encoding="utf-8"))

anchors = {
    "forest": ROOT / "art_raw/refs/sample_cute_1.png",
    "ocean": ROOT / "art_raw/toys_anchor/anchor_jelly.png",
    "magma": ROOT / "art_raw/toys_anchor/anchor_mecha.png",
    "astral": ROOT / "art_raw/toys_anchor/anchor_astro.png",
}
ref_urls = {}
for key, p in anchors.items():
    print(f"Uploading {key} anchor...", flush=True)
    url = upload_ref(str(p))
    ref_urls[key] = url
    print(f"  -> {url}", flush=True)

cute_style = (
    "designer vinyl toy blind box figure, Pop Mart style art toy, 3D product render, ultra cute chibi proportions "
    "(2.5 head-to-body ratio), huge glossy sparkling eyes with bright catchlights, rosy blush cheeks, "
    "soft studio lighting, single centered figure with generous transparent margin around whole figure and base, "
    "isolated on transparent background, NO background scenery, NO text, NO letters, NO box, NO watermark"
)
chaser_style = (
    "luxury secret chaser limited edition blind box figure, high-end art toy statue, 3D product render, "
    "extraordinarily detailed sculpt and glossy metallic/pearlescent paint finish, dramatic rim light, "
    "single centered figure with generous transparent margin around whole figure and display base, "
    "isolated on transparent background, NO background scenery, NO text, NO letters, NO watermark"
)

jobs = []
for s in series_list:
    mat = s["materialPrompt"]
    for t in s["toys"]:
        out = ROOT / f"art_raw/toys/{t['id']}.png"
        out.parent.mkdir(parents=True, exist_ok=True)
        if t["rarity"] == "SE":
            prompt = f"Subject: {t['subject']}. Use lavish {mat} accents. {chaser_style}"
            job = {"name": t["id"], "size": "1024x1024", "background": "transparent", "output": str(out), "description": prompt}
        else:
            prompt = (
                f"Subject to draw: {t['subject']}. "
                f"Material: {mat}. "
                f"IMPORTANT: Draw ONLY the subject described above (do NOT copy the species of the reference image; "
                f"use reference ONLY for its toy art style, proportions, rendering quality and lighting). {cute_style}"
            )
            job = {
                "name": t["id"], "size": "1024x1024", "background": "transparent", "output": str(out),
                "refs": [ref_urls[s["refKey"]]], "description": prompt,
            }
        jobs.append(job)

# Run cute bases first so shelves fill fast, chasers last
jobs.sort(key=lambda j: (1 if "_se" in j["name"] else 0, j["name"]))
(ROOT / "scripts/jobs_toys_all.json").write_text(json.dumps(jobs, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Total figure jobs: {len(jobs)}", flush=True)
run_batch(jobs, batch_size=14)
