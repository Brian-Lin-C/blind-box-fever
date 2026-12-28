import json
from pathlib import Path
from batch_gen import run_batch, upload_ref

ROOT = Path(__file__).resolve().parent.parent

STYLE = (
    "High-end 3D blind box vinyl art toy collectible figure, premium Pop Mart quality sculpt and paint finish, "
    "matte soft-touch and glossy vinyl materials, studio product lighting with soft shadows and crisp rim light, "
    "single centered subject fully visible with generous transparent margin around the whole figure and its small base, "
    "isolated on transparent background, NO box, NO packaging, NO text, NO letters, NO Chinese characters, NO numbers, NO watermark, NO logo. "
    "Subject to sculpt: "
)
STYLE_END = (
    ". Craftsmanship is very detailed and polished, but the character expression / situation is absurdly funny, "
    "exaggerated and meme-worthy, strong visual comedy contrast."
)
WEIRD_STYLE = (
    "Product render of a surreal blind box collectible item, studio product lighting, ultra detailed texture, "
    "single centered item fully visible with generous transparent margin, isolated on transparent background, "
    "NO box, NO text, NO letters, NO Chinese characters, NO numbers, NO watermark. Item: "
)

ref_url = upload_ref(str(ROOT / "art_raw/refs/sample_cute_1.png"))
print("Ref URL:", ref_url, flush=True)

items = [
    ("meme_1", "a chubby white cat vinyl figure completely melting and slumping flat like a puddle of dough, huge dark purple eye bags, dead hopeless half-closed eyes staring into the void, tiny dark rain cloud floating above its head with tiny blue raindrops, wearing a tiny rumpled office shirt collar"),
    ("meme_2", "a round chubby short-legged green crocodile vinyl figure wearing a crooked bright yellow food-delivery helmet and carrying a giant oversized square yellow delivery backpack on its back, big blue sweat drops flying, running desperately with tiny legs mid-air, panicked cute expression"),
    ("meme_3", "a smug chubby shiba inu boss vinyl figure in a tiny navy business suit and red tie, grinning widely showing sparkling teeth, proudly pointing upward at a gigantic transparent glowing golden pancake pie impossibly big on top of a long wooden stick, satirical boss meme"),
    ("meme_4", "a chubby hamster vinyl figure holding an upside-down completely empty tiny leather wallet, two tiny moths flying out and a tiny cartoon spider dangling on a thread from inside, crying big waterfall tears with a shocked open mouth, broke payday meme"),
    ("meme_5", "a cute shiba inu dog vinyl figure leaning forward with paws pressed together pleading, sparkly starry puppy-dog eyes reflecting tiny gold coins, drooling from the corner of its mouth with a greedy expectant grin, rosy blush cheeks"),
    ("meme_6", "a pale round penguin vinyl figure wearing thick round black glasses, a mint fever cooling patch on its forehead, holding a stainless steel thermos bottle in one flipper and leaning on a tiny wooden crutch, dark eye circles, weak smile making a brave peace sign"),
    ("ugly_1", "a chunky brown capybara vinyl figure with a derpy cross-eyed blank stare, mouth slightly open in a dumb happy o-shape, a tiny yellow duck balancing on top of its square blocky head, a tiny transparent drool bubble"),
    ("ugly_2", "a chubby baby blue shark vinyl figure with a huge crooked sideways mouth full of mismatched tiny blunt teeth, one big round eye and one tiny squinting eye, tiny fins sticking out awkwardly, goofy asymmetric face"),
    ("ugly_3", "a round lime-green baby dinosaur vinyl figure with extreme googly crossed eyes looking down at its own chubby belly, biting its own stubby tail like a pacifier, tiny round back spikes"),
    ("ugly_4", "a chubby white garlic-bulb shaped cat figure, head sculpted like plump garlic cloves with green sprout tips, grumpy squinting cat face with pink cheeks, paws hugging its garlic skin coat"),
    ("ugly_5", "a lumpy brown potato-shaped teddy bear vinyl figure with tiny potato dimples, cute pink inner ears and two tiny green sprouts growing from its head like hair, simple dot eyes and shy smile"),
    ("ugly_6", "a round shiny brown avocado pit character wearing an opened green avocado half as a cape, big oval yellow-green eyes and thick unimpressed eyebrows, tiny stick arms and legs"),
]

weird_items = [
    ("weird_1", "a luxury miniature metallic champagne-gold toy sports sedan car model, ultra shiny polished die-cast metal body, crystal headlights, silver rims, standing on a tiny black display base, high-end car model collectible"),
    ("weird_2", "a crumpled folded pale pink paper note tied with a tiny red string bow, folded into a messy origami square packet, wrinkled paper texture, standing upright like a tiny sculpture on a small round base, completely blank paper surface with ABSOLUTELY NO writing, NO text, NO letters"),
    ("weird_3", "a shiny metallic gold rectangular lucky ticket charm with ornate embossed star and crown patterns and perforated edges, dangling on a tiny red silk ribbon, plain patterns only, ABSOLUTELY NO text, NO letters, NO numbers"),
    ("weird_4", "a miniature bright blue flexible plastic refill pouch bag standing upright with a round screw spout cap on top, decorated with simple white wave swirls only, ABSOLUTELY NO text, NO letters, NO label writing"),
    ("weird_5", "a giant shiny golden hex-head metal screw character with two cute glossy black eyes and tiny chubby hands hugging its own metallic threaded body, polished gold metal texture, adorable absurd hardware mascot"),
    ("weird_6", "a glossy half watermelon rind worn upside down like a green warrior helmet on a tiny round white mochi blob character with black seed-shaped eyebrows, juicy red and green rind texture"),
]

jobs = []
for name, sub in items:
    out = ROOT / f"art_raw/memes/{name}.png"
    jobs.append({
        "name": name, "size": "1024x1024", "background": "transparent", "output": str(out),
        "refs": [ref_url],
        "description": (
            STYLE + sub + STYLE_END +
            " IMPORTANT: Use the reference image ONLY for the 3D vinyl toy material, lighting and studio quality, "
            "do NOT copy the animal species of the reference image, draw ONLY the subject described above."
        ),
    })
for name, sub in weird_items:
    out = ROOT / f"art_raw/memes/{name}.png"
    jobs.append({
        "name": name, "size": "1024x1024", "background": "transparent", "output": str(out),
        "description": WEIRD_STYLE + sub,
    })

(ROOT / "scripts/jobs_memes.json").write_text(json.dumps(jobs, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Total meme jobs: {len(jobs)}", flush=True)
summary = run_batch(jobs, batch_size=18)
(ROOT / "art_raw/memes/summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
