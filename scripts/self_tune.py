"""
Block-coordinate self-iterating balance tuner.
Stage A: XP & shop-level unlock schedule (chain, magma, astral, prestige milestones).
Stage B: SE drop scarcity (base rate + soft pity).
Stage C: Economy return rate, shelf growth, zero deadlock & channel differentiation.
Outputs converged parameters to src/game/balance.json.
"""
import copy
import json
import random
from pathlib import Path

SERIES = json.loads(Path("src/game/toys.json").read_text(encoding="utf-8"))
PRICES = [s["price"] for s in SERIES]
TOY_LOOKUP = {t["id"]: (t, s_idx) for s_idx, s in enumerate(SERIES) for t in s["toys"]}
Q_SHELF_MULT = [0.5, 0.8, 1.0, 1.4, 2.2]

DEFAULTS = {
    "qWeights": [16, 38, 26, 17, 3],
    "qCashMult": [-0.30, 0.20, 0.60, 1.60, 4.5],
    "seBase": [0.006, 0.008, 0.010, 0.013],
    "seSoftStart": 80,
    "seSoftStep": 0.006,
    "seHardCap": 135,
    "seJackpotMult": 12.0,
    "shelfYieldRate": 0.006,
    "caseToyYieldGold": 3.0,
    "handBaseInterval": 0.65,
    "handStepFactor": 0.87,
    "autoUnlockCost": 450,
    "autoBaseInterval": 1.8,
    "autoStepFactor": 0.86,
    "newToyDiscoverMult": 0.5,
    "unlockLevels": {"chain": 5, "ocean": 3, "magma": 8, "showcase": 4, "astral": 15, "prestige": 22},
    "xpPerLevelBase": 300.0,
    "xpLevelGrowth": 1.2,
    "xpNewToy": 18.0,
    "xpBoxSoftCapPerMin": 60.0,
    "xpUpgradeDone": 25.0,
    "channel": {
        "official": {"priceMult": 1.0, "fakeProb": 0.0, "seMult": 1.0, "qShift": 0},
        "wholesale": {"priceMult": 0.8, "fakeProb": 0.04, "seMult": 1.0, "qShift": 0},
        "shady": {"priceMult": 0.5, "fakeProb": 0.24, "seMult": 0.5, "qShift": 9},
    },
}


def run_one(p, policy, seed, minutes=60):
    rng = random.Random(seed)
    lv, xp, box_win, box_timer = 1, 0.0, 0.0, 0.0
    hand_lv = auto_lv = recycle_lv = luck_lv = 0
    auto_enabled = False
    shelf_ids, best_q, owned = [], {}, {}
    wall_cap = 4
    since_se = boxes = se = fakes = 0
    t = 0.0
    manual_next = 1.0
    auto_next = 8.0
    shop_next = 2.0
    low_t = stall_s = 0.0
    unlock_t = {}
    ul = p["unlockLevels"]
    xp_base, xp_grow = p["xpPerLevelBase"], p["xpLevelGrowth"]
    xp_new, xp_cap, xp_upg = p["xpNewToy"], p["xpBoxSoftCapPerMin"], p["xpUpgradeDone"]
    p_prices = PRICES

    def add_xp(amt, from_box=False):
        nonlocal lv, xp, box_win
        if from_box:
            avail = max(0.0, xp_cap - box_win)
            amt = min(amt, avail)
            box_win += amt
        xp += amt
        while lv < 30 and xp >= xp_base * (xp_grow ** (lv - 1)):
            xp -= xp_base * (xp_grow ** (lv - 1))
            lv += 1
            for k, th in ul.items():
                if lv >= th and k not in unlock_t:
                    unlock_t[k] = round(t / 60.0, 2)

    def gps_now():
        s = 0.0
        for tid in shelf_ids:
            tdef = TOY_LOOKUP[tid][0]
            s += tdef["value"] * p["shelfYieldRate"] * Q_SHELF_MULT[best_q.get(tid, 2)]
        extra = sum(1 for tid in owned if tid not in shelf_ids)
        s += extra * p["caseToyYieldGold"]
        return max(s, 1.5)

    def open_box(si, ch_key):
        nonlocal since_se, boxes, se, fakes
        gold_ref = state_gold[0]
        ser = SERIES[si]
        pr = PRICES[si]
        ch = p["channel"][ch_key]
        cost = pr * ch["priceMult"]
        hot_mult = 2.0 if si == int(t // 180) % 4 else 1.0
        gold_ref -= cost
        boxes += 1

        rate = p["seBase"][si] * ch["seMult"] * (1 + luck_lv * 0.05)
        if since_se >= p["seSoftStart"]:
            rate += (since_se - p["seSoftStart"] + 1) * p["seSoftStep"]
        if since_se + 1 >= p["seHardCap"] or rng.random() < min(1.0, rate):
            since_se = 0
            se += 1
            sid = [x["id"] for x in ser["toys"] if x["rarity"] == "SE"][0]
            is_new = owned.get(sid, 0) == 0
            owned[sid] = owned.get(sid, 0) + 1
            best_q[sid] = 4
            gold_ref += pr * p["seJackpotMult"] * hot_mult
            if sid not in shelf_ids and len(shelf_ids) < wall_cap:
                shelf_ids.append(sid)
            add_xp(xp_new * 2 if is_new else 15.0)
            state_gold[0] = max(0.0, gold_ref)
            return

        since_se += 1
        if rng.random() < ch["fakeProb"]:
            fakes += 1
            gold_ref += (cost * 4.0 * hot_mult) if rng.random() < 0.05 else (-cost * 0.05)
            add_xp(2.0, from_box=True)
            state_gold[0] = max(0.0, gold_ref)
            return

        ws = [p["qWeights"][0] + ch["qShift"], p["qWeights"][1], max(4, p["qWeights"][2] - ch["qShift"] * 0.8), p["qWeights"][3], p["qWeights"][4]]
        r = rng.random() * sum(ws)
        acc = 0
        qi = 0
        for i in range(5):
            acc += ws[i]
            if r <= acc:
                qi = i
                break
        bw = ser["baseWeights"]
        rw = rng.random() * (bw["N"] + bw["R"] + bw["SR"])
        br = "N" if rw < bw["N"] else ("R" if rw < bw["N"] + bw["R"] else "SR")
        pool = [x for x in ser["toys"] if x["rarity"] == br]
        toy = pool[int(rng.random() * len(pool))]
        tid = toy["id"]
        prev_q = best_q.get(tid, -1)
        is_new = owned.get(tid, 0) == 0
        owned[tid] = owned.get(tid, 0) + 1
        if qi > prev_q:
            best_q[tid] = qi
        qm = p["qCashMult"][qi] + (recycle_lv * 0.035 if qi in (1, 2) else 0.0)
        gold_ref += pr * qm * hot_mult
        if is_new:
            gold_ref += pr * p["newToyDiscoverMult"]
            add_xp(xp_new)
            if len(shelf_ids) < wall_cap and tid not in shelf_ids:
                shelf_ids.append(tid)
        else:
            add_xp(2.0, from_box=True)
        state_gold[0] = max(0.0, gold_ref)

    state_gold = [1200.0]

    def spend():
        nonlocal hand_lv, auto_lv, auto_enabled, recycle_lv, luck_lv, wall_cap
        g = state_gold[0]
        hc = int(180 * (1.72 ** hand_lv))
        if hand_lv < 8 and g >= hc * 1.5:
            state_gold[0] -= hc; hand_lv += 1; add_xp(xp_upg); return
        ac = p["autoUnlockCost"] if auto_lv == 0 else int(260 * (1.62 ** (auto_lv - 1)))
        if auto_lv < 14 and lv >= 3 and g >= ac * 1.35:
            state_gold[0] -= ac; auto_lv += 1; auto_enabled = True; add_xp(xp_upg); return
        if wall_cap < 8 and g >= 350:
            state_gold[0] -= 350; wall_cap += 1; add_xp(xp_upg); return
        rc = int(160 * (1.55 ** recycle_lv))
        if recycle_lv < 10 and g >= rc * 2:
            state_gold[0] -= rc; recycle_lv += 1; add_xp(xp_upg); return
        lc = int(210 * (1.6 ** luck_lv))
        if luck_lv < 10 and g >= lc * 2:
            state_gold[0] -= lc; luck_lv += 1

    def active_now():
        if policy == "active":
            return True
        m = t / 60.0
        if m < 3:
            return True
        if auto_lv >= 3:
            return (m % 6.0) < 1.6
        return (m % 3.5) < 2.0

    early_gps = 1.5
    limit = minutes * 60.0
    while t < limit:
        cand = [t + 5.0, shop_next]
        if auto_enabled and auto_lv > 0:
            cand.append(max(auto_next, t + 0.05))
        else:
            auto_next = t + 2.0
        if active_now():
            cand.append(max(manual_next, t + 0.05))
        else:
            manual_next = t + 1.0
        nxt = max(min(cand), t + 0.05)
        el = max(0.0, nxt - t)
        state_gold[0] += gps_now() * el
        box_timer += el
        if box_timer >= 60:
            box_win = 0.0
            box_timer = 0.0
        t = nxt
        if state_gold[0] < 60 and gps_now() < 3.0 and lv < 4:
            low_t += el
            if low_t >= 25:
                stall_s += 1
                low_t = 0
        else:
            low_t = 0.0
        if early_gps == 1.5 and t >= 180:
            early_gps = gps_now()
        if auto_enabled and auto_lv > 0 and t >= auto_next:
            si = [0] + ([1] if lv >= ul["ocean"] else []) + ([2] if lv >= ul["magma"] else []) + ([3] if lv >= ul["astral"] else [])
            si = max(si) if state_gold[0] >= PRICES[max(si)] else min(si)
            ch_key = "wholesale" if policy != "shady_auto" else "shady"
            cost = PRICES[si] * p["channel"][ch_key]["priceMult"]
            itv = max(0.09, p["autoBaseInterval"] * (p["autoStepFactor"] ** (auto_lv - 1)))
            auto_next = t + itv
            if state_gold[0] >= cost:
                open_box(si, ch_key)
        if active_now() and t >= manual_next:
            itv = max(0.14, p["handBaseInterval"] * (p["handStepFactor"] ** hand_lv))
            manual_next = t + itv
            u = [0] + ([1] if lv >= ul["ocean"] else []) + ([2] if lv >= ul["magma"] else []) + ([3] if lv >= ul["astral"] else [])
            hot = int(t // 180) % 4
            si = hot if hot in u and state_gold[0] >= PRICES[hot] * 3 else max([x for x in u if state_gold[0] >= PRICES[x] * 2.5] or [0])
            ch_key = "shady" if policy == "shady_manual" else "official"
            if state_gold[0] >= PRICES[si] * p["channel"][ch_key]["priceMult"]:
                open_box(si, ch_key)
        elif t >= manual_next:
            manual_next = t + 1.0
        if t >= shop_next:
            shop_next = t + 0.5
            spend()

    return {
        "lv": lv, "boxes": boxes, "se": se, "se_per_100": se / max(1, boxes) * 100, "fakes": fakes,
        "chain_min": unlock_t.get("chain", 99), "ocean_min": unlock_t.get("ocean", 99),
        "magma_min": unlock_t.get("magma", 99), "astral_min": unlock_t.get("astral", 99),
        "prestige_min": unlock_t.get("prestige", 99),
        "stalls": stall_s, "gps_end": gps_now(), "early_gps": early_gps, "gold": state_gold[0],
    }


def eval_policies(p):
    res = {}
    for pol in ("active", "idle_balanced", "shady_manual"):
        rs = [run_one(p, pol, seed=s * 31 + 5) for s in range(3)]
        a = {k: sum(r[k] for r in rs) / len(rs) for k in rs[0]}
        for k in a:
            a[k] = round(a[k], 2)
        res[pol] = a
    return res


def score_a(p, s):
    a = s["active"]
    pen = 0.0
    for k, lo, hi in (("chain_min", 5, 12), ("magma_min", 10, 20), ("astral_min", 22, 38), ("prestige_min", 34, 56)):
        v = a[k]
        if v > 90:
            pen += 80 + (60 - hi)
        elif v < lo:
            pen += (lo - v) * 8
        elif v > hi:
            pen += (v - hi) * 8
    for pol in ("active", "idle_balanced", "shady_manual"):
        if s[pol]["stalls"] > 0:
            pen += s[pol]["stalls"] * 30
    return pen


def main():
    p = copy.deepcopy(DEFAULTS)
    # ---- Stage A: XP pacing grid / coordinate search ----
    best = None
    best_p = None
    for xb in (220, 300, 380, 460):
        for gr in (1.14, 1.18, 1.22, 1.26):
            for xn in (8, 14, 20, 28):
                for xc in (25, 45, 80):
                    q = copy.deepcopy(p)
                    q["xpPerLevelBase"], q["xpLevelGrowth"], q["xpNewToy"], q["xpBoxSoftCapPerMin"] = xb, gr, xn, xc
                    sc = score_a(q, eval_policies(q))
                    if best is None or sc < best:
                        best, best_p = sc, q
    p = best_p
    s = eval_policies(p)
    print(f"Stage A done score={best:.2f} | active unlocks chain={s['active']['chain_min']}m magma={s['active']['magma_min']}m astral={s['active']['astral_min']}m prestige={s['active']['prestige_min']}m", flush=True)

    # Fine local tweak Stage A
    for it in range(18):
        improved = False
        for key, steps in (("xpPerLevelBase", (-20, 20)), ("xpLevelGrowth", (-0.01, 0.01)), ("xpNewToy", (-2, 2)), ("xpBoxSoftCapPerMin", (-10, 10))):
            for d in steps:
                q = copy.deepcopy(p)
                q[key] = round(q[key] + d, 3)
                sc = score_a(q, eval_policies(q))
                if sc < best:
                    best, p, improved = sc, q, True
                    s = eval_policies(p)
                    break
            if improved:
                break
        if best <= 0.5:
            break
    print(f"Stage A refined score={best:.2f} | chain={s['active']['chain_min']}m ocean={s['active']['ocean_min']}m magma={s['active']['magma_min']}m astral={s['active']['astral_min']}m prestige={s['active']['prestige_min']}m", flush=True)

    # ---- Stage B: SE scarcity (seBase scale & softStep) ----
    def score_b(q):
        ss = eval_policies(q)
        pen = 0.0
        for pol in ("active", "idle_balanced"):
            v = ss[pol]["se_per_100"]
            if v < 0.85:
                pen += (0.85 - v) * 100
            elif v > 1.45:
                pen += (v - 1.45) * 100
        # Channel differentiation: shady SE rate should be below official manual SE rate
        if ss["shady_manual"]["se"] > ss["active"]["se"]:
            pen += 30
        pen += score_a(q, ss) * 0.5
        return pen, ss

    sb, bs = score_b(p)
    for mult in (0.8, 0.95, 1.1, 1.25):
        for step in (0.004, 0.005, 0.006):
            q = copy.deepcopy(p)
            q["seBase"] = [round(x * mult, 5) for x in q["seBase"]]
            q["seSoftStep"] = step
            sc, ss = score_b(q)
            if sc < sb:
                sb, p, bs = sc, q, ss
    print(f"Stage B score={sb:.2f} SE/100 active={bs['active']['se_per_100']} shady={bs['shady_manual']['se_per_100']}", flush=True)

    # ---- Stage C: Economy & shelf growth ----
    def score_c(q):
        ss = eval_policies(q)
        pen = 0.0
        b = ss["idle_balanced"]
        r = b["gps_end"] / max(1, b["early_gps"])
        if r < 4:
            pen += (4 - r) * 30
        elif r > 80:
            pen += (r - 80) * 2
        if b["stalls"] > 0 or ss["active"]["stalls"] > 0 or ss["shady_manual"]["stalls"] > 0:
            pen += 500
        pen += score_b(q)[0] * 0.6
        return pen, ss

    sc, cs = score_c(p)
    for it in range(20):
        improved = False
        for field, factor in (("shelfYieldRate", 0.85), ("shelfYieldRate", 1.15), ("caseToyYieldGold", 0.8), ("caseToyYieldGold", 1.2)):
            q = copy.deepcopy(p)
            q[field] = q[field] * factor
            c, st = score_c(q)
            if c < sc:
                sc, p, cs, improved = c, q, st, True
                break
        if not improved:
            break
    print(f"Stage C score={sc:.2f} gps_ratio={(cs['idle_balanced']['gps_end']/cs['idle_balanced']['early_gps']):.1f}x stalls={[cs[k]['stalls'] for k in cs]}", flush=True)

    # Final clean numbers
    fp = copy.deepcopy(p)
    fp["qWeights"] = [int(round(x)) for x in fp["qWeights"]]
    fp["qCashMult"] = [round(x, 3) for x in fp["qCashMult"]]
    fp["seBase"] = [round(x, 4) for x in fp["seBase"]]
    fp["shelfYieldRate"] = round(fp["shelfYieldRate"], 5)
    fp["caseToyYieldGold"] = round(fp["caseToyYieldGold"], 2)
    fp["handBaseInterval"] = round(fp["handBaseInterval"], 3)
    fp["handStepFactor"] = round(fp["handStepFactor"], 3)
    fp["xpPerLevelBase"] = round(fp["xpPerLevelBase"], 1)
    fp["xpLevelGrowth"] = round(fp["xpLevelGrowth"], 3)
    fp["xpNewToy"] = round(fp["xpNewToy"], 1)
    fp["newToyDiscoverMult"] = round(fp["newToyDiscoverMult"], 2)
    fp["xpBoxSoftCapPerMin"] = round(fp["xpBoxSoftCapPerMin"], 1)
    fp["xpUpgradeDone"] = round(fp["xpUpgradeDone"], 1)
    Path("src/game/balance.json").write_text(json.dumps(fp, ensure_ascii=False, indent=2), encoding="utf-8")

    final_stats = eval_policies(fp)
    print("=== FINAL balance.json ===")
    print(json.dumps(fp, ensure_ascii=False, indent=2))
    print("=== FINAL STATS (60min) ===")
    print(json.dumps(final_stats, ensure_ascii=False, indent=2))
    print("Final scores: A=", score_a(fp, final_stats), "B=", score_b(fp)[0], "C=", score_c(fp)[0])


if __name__ == "__main__":
    main()
