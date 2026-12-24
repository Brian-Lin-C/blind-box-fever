"""Monte Carlo simulation of current vs proposed blind box probabilities & 5-tier quality economy."""
import json
import random
from pathlib import Path

random.seed(20261224)

series = json.loads(Path("src/game/toys.json").read_text(encoding="utf-8"))

print("=" * 72)
print("PART A: CURRENT MODEL SE(大隐藏) DROPS SIMULATION (real openBoxes logic)")
print("=" * 72)
for s in series:
    base_se = s["seChance"]
    counts = []
    first_hit_boxes = []
    for run in range(5000):
        lm = 0
        se = 0
        first = None
        for b in range(1, 501):
            force = lm >= 100
            if force:
                hit = True
                lm = 0
            else:
                hit = random.random() < base_se
            if hit:
                se += 1
                if first is None:
                    first = b
            else:
                lm = min(100, lm + 5.5)
        counts.append(se)
        first_hit_boxes.append(first if first else 501)
    avg_se_100 = sum(c for c in counts) / len(counts) / 5
    # compute SE in first 100 explicitly
    c100 = []
    f100 = []
    for run in range(5000):
        lm = 0
        se = 0
        first = None
        for b in range(1, 101):
            if lm >= 100:
                hit, lm = True, 0
            else:
                hit = random.random() < base_se
            if hit:
                se += 1
                if first is None:
                    first = b
            else:
                lm = min(100, lm + 5.5)
        c100.append(se)
        f100.append(first)
    got_se_100 = sum(1 for f in f100 if f is not None) / 50
    avg100 = sum(c100) / len(c100)
    print(f"{s['name']} 基础SE={base_se*100:.1f}%: 前100盒平均出 {avg100:.2f} 只SE，{got_se_100:.0f}% 玩家在100盒内至少出1只")

print("\n" + "=" * 72)
print("PART B: REAL-WORLD BENCHMARK (Pop Mart standard 1/144 = 0.69%, 1/96 ~ 1.04%, 1/72 ~ 1.39%)")
print("=" * 72)
for rate in [1/144, 1/96, 1/72, 0.015, 0.006]:
    N = 20000
    hit_100 = 0
    firsts = []
    for _ in range(N):
        first = next((i + 1 for i in range(500) if random.random() < rate), 501)
        firsts.append(first)
        if first <= 100:
            hit_100 += 1
    firsts.sort()
    med = firsts[N // 2]
    print(f"纯随机率 {rate*100:.2f}%: 100盒内至少中1次={hit_100/N*100:.1f}%, 首次中位数={med}盒")

print("\n" + "=" * 72)
print("PART C: PROPOSED 5-TIER QUALITY + SUPPLIER CHANNEL + TUNED SE (pity 80, base SE 0.8%/1.2%/1.6%/2.2%)")
print("=" * 72)
# Five quality tiers for non-SE figures:
# 瑕疵残次(扣钱/极低值) 12% -> 0.3x value (-15% box price penalty? simulate loss = box price*0.3)
# 普通通货(5档之2) 38% -> 0.6x value
# 良品优品(5档之3) 30% -> 1.0x value
# 精品高货(5档之4) 17% -> 1.8x value + extra shards
# 极品德高(5档之5) 3% -> 3.5x value
# SE 大隐藏 replaces roll on seChance roll (0.8% forest ...), value ~ 30x base avg non-SE value, plus jackpot gold = box_price * 18 (jackpot burst!)
# Supplier channels for each box:
# 官方旗舰(1.0x price, 0% 盗版, SE chance 1.0x)
# 折扣批发(0.8x price, 6% 概率盗版盒, SE chance 1.0x)
# 路边奸商(0.5x price, 28% 概率盗版盒+品质劣化(瑕疵率翻倍), SE chance 0.5x 但可抽出山寨隐藏邪神彩蛋)
# 盗版盒: 开出邪神山寨公仔(娱乐收藏, 不值钱: 返0.15x price, 扣15金"智商税", 小概率开出搞笑隐藏邪神值 5x price)

tiers = [
    ("瑕疵残次", 0.12, 0.30, -0.25),  # multiplier on toy value + extra penalty ratio on box price
    ("普通通货", 0.38, 0.65, 0.0),
    ("良品优品", 0.30, 1.0, 0.0),
    ("精品高货", 0.17, 1.9, 0.0),
    ("极品臻藏", 0.03, 4.0, 0.0),
]

channels = [
    {"name": "官方旗舰", "priceMult": 1.0, "fakeProb": 0.0, "seMult": 1.0, "qualityShift": 0.0},
    {"name": "折扣批发", "priceMult": 0.8, "fakeProb": 0.06, "seMult": 1.0, "qualityShift": 0.0},
    {"name": "路边奸商", "priceMult": 0.5, "fakeProb": 0.28, "seMult": 0.5, "qualityShift": -0.12},
]

new_se = {"forest": 0.008, "ocean": 0.011, "magma": 0.014, "astral": 0.018}

for s in series:
    sid = s["id"]
    se_rate = new_se[sid]
    se_val = s["toys"][-1]["value"]
    non_se_avg_val = sum(t["value"] for t in s["toys"] if t["rarity"] != "SE") / 12
    base_price = s["price"]

    for ch in channels:
        N = 20000
        ses = []
        fakes = []
        first_se = []
        for _ in range(N):
            se = 0
            fake = 0
            lm = 0
            first = None
            for b in range(1, 201):
                roll_se = (lm >= 80) or (random.random() < se_rate * ch["seMult"])
                if lm >= 80:
                    lm = 0
                if roll_se:
                    se += 1
                    if first is None:
                        first = b
                else:
                    if random.random() < ch["fakeProb"]:
                        fake += 1
                        # fake box output
                        lm = min(80, lm + 3)
                        continue
                    lm = min(80, lm + 4)
            ses.append(se)
            fakes.append(fake)
            if first:
                first_se.append(first)
        avg_se_100 = sum(1 for _ in [0] for f in first_se if f <= 100) # placeholder
        # compute clean first-100 SE probability separately below

    # Clean per-channel EV & SE stats per 100 boxes (first 100 window)
    print(f"\n系列: {s['name']} (单盒标价 {base_price} 金, SE目标概率 {se_rate*100:.2f}%, 大隐藏保底 80 盒)")
    for ch in channels:
        N = 30000
        got_se_100 = 0
        se_totals = []
        fake_totals = []
        gold_net_totals = []
        firsts = []
        for _ in range(N):
            lm = 0
            se_cnt = 0
            fake_cnt = 0
            net_gold = 0
            first = None
            for b in range(1, 101):
                cost = base_price * ch["priceMult"]
                net_gold -= cost
                is_se = (lm >= 80) or (random.random() < se_rate * ch["seMult"])
                if lm >= 80:
                    lm = 0
                if is_se:
                    se_cnt += 1
                    if first is None:
                        first = b
                    # SE gives toy (kept on shelf producing value!) + instant jackpot gold
                    net_gold += se_val * 0.55
                    lm = min(80, lm + 10)
                    continue
                lm = min(80, lm + 4)
                if random.random() < ch["fakeProb"]:
                    fake_cnt += 1
                    # 盗版邪神手办：回收极少，还倒贴智商税 10%
                    net_gold += -cost * 0.12 + non_se_avg_val * 0.12
                    continue
                # 五档品质 roll with qualityShift
                weights = []
                for idx, (_, w, mult, pen) in enumerate(tiers):
                    ww = w
                    if ch["qualityShift"] < 0 and idx == 0:
                        ww += abs(ch["qualityShift"]) * 100 * 0.6
                    if ch["qualityShift"] < 0 and idx >= 3:
                        ww = max(1, ww - 2)
                    weights.append(ww)
                tot = sum(weights)
                r = random.random() * tot
                acc = 0
                chosen = tiers[0]
                for idx, t in enumerate(tiers):
                    acc += weights[idx]
                    if r <= acc:
                        chosen = t
                        break
                mult = chosen[2]
                pen = chosen[3]
                val = non_se_avg_val * mult
                net_gold += val * 0.55 + cost * pen
            se_totals.append(se_cnt)
            fake_totals.append(fake_cnt)
            gold_net_totals.append(net_gold)
            firsts.append(first)
            if first is not None and first <= 100:
                got_se_100 += 1
        print(
            f"  {ch['name']}({ch['priceMult']:.1f}倍价, 盗版率{ch['fakeProb']*100:.0f}%): "
            f"100盒内至少出1只SE={got_se_100/N*100:.1f}%, 平均100盒SE={sum(se_totals)/N:.2f}只, "
            f"平均盗版盒={sum(fake_totals)/N:.1f}次, 平均单盒净现金流={sum(gold_net_totals)/N/100:+.1f}金 (盒价{base_price*ch['priceMult']:.0f})"
        )
