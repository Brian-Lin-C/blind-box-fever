"""Clean vectorized Monte-Carlo balance self-tuner. Outputs src/game/balance.json."""
import copy
import json
from pathlib import Path
import numpy as np

SERIES = json.loads(Path("src/game/toys.json").read_text(encoding="utf-8"))
PRICES = np.array([s["price"] for s in SERIES], dtype=np.float64)
TOY_VALS = []
SER_N, SER_R, SER_SR, SER_SE = [], [], [], []
for s in SERIES:
    ids = {"N": [], "R": [], "SR": [], "SE": []}
    for t in s["toys"]:
        gi = len(TOY_VALS)
        TOY_VALS.append(t["value"])
        ids[t["rarity"]].append(gi)
    SER_N.append(np.array(ids["N"]))
    SER_R.append(np.array(ids["R"]))
    SER_SR.append(np.array(ids["SR"]))
    SER_SE.append(ids["SE"][0])
TOY_VALS = np.array(TOY_VALS, dtype=np.float64)
Q_MULT = np.array([0.5, 0.8, 1.0, 1.4, 2.2])

DEFAULTS = {
    "qWeights": [16, 38, 26, 17, 3],
    "qCashMult": [-0.30, 0.20, 0.60, 1.60, 4.50],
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


def run_sim(p, policy, N=200, minutes=60, seed=42):
    rng = np.random.default_rng(seed)
    ul = p["unlockLevels"]
    chd = p["channel"]
    gold = np.full(N, 1200.0)
    lv = np.ones(N, dtype=int)
    xp = np.zeros(N)
    box_win = np.zeros(N)
    hand_lv = np.zeros(N, dtype=int)
    auto_lv = np.zeros(N, dtype=int)
    recycle_lv = np.zeros(N, dtype=int)
    luck_lv = np.zeros(N, dtype=int)
    wall_cap = np.full(N, 4, dtype=int)
    shelf_idx = np.full((N, 16), -1, dtype=int)
    case_cnt = np.zeros(N, dtype=int)
    best_q = np.full((N, 52), -1, dtype=int)
    copies = np.zeros((N, 52), dtype=int)
    since_se = np.zeros(N, dtype=int)
    boxes = np.zeros(N, dtype=int)
    se_cnt = np.zeros(N, dtype=int)
    fakes = np.zeros(N, dtype=int)
    man_cd = np.full(N, 1.0)
    auto_cd = np.full(N, 8.0)
    shop_cd = np.full(N, 1.0)
    low_t = np.zeros(N)
    stall_cnt = np.zeros(N, dtype=int)

    unlock_time = {k: np.full(N, 999.0) for k in ("chain", "ocean", "magma", "astral", "prestige")}
    unlock_time["ocean"][:] = np.where(ul["ocean"] <= 1, 0.0, 999.0)
    thresholds = {
        "chain": ul["chain"], "ocean": ul["ocean"], "magma": ul["magma"],
        "astral": ul["astral"], "prestige": ul["prestige"],
    }

    def level_check():
        nonlocal xp
        while True:
            need = p["xpPerLevelBase"] * (p["xpLevelGrowth"] ** (lv - 1))
            up = (lv < 30) & (xp >= need)
            if not np.any(up):
                break
            xp[up] -= need[up]
            lv[up] += 1
            t_min = t_now / 60.0
            for k, th in thresholds.items():
                hit = (lv >= th) & (unlock_time[k] > 900)
                unlock_time[k][hit] = t_min

    def xp_gain(amount, mask=None, from_box=False):
        nonlocal xp, box_win
        a = np.broadcast_to(np.asarray(amount, dtype=np.float64), (N,)).copy()
        if mask is not None:
            a = np.where(mask, a, 0.0)
        if from_box:
            a = np.minimum(a, np.maximum(0.0, p["xpBoxSoftCapPerMin"] - box_win))
            box_win += a
        xp += a
        level_check()

    def gps():
        m = shelf_idx >= 0
        safe = np.where(m, shelf_idx, 0)
        rows = np.arange(N)[:, None]
        qv = np.where(m, Q_MULT[np.clip(best_q[rows, safe], 0, 4)], 0.0)
        vv = np.where(m, TOY_VALS[safe], 0.0)
        s = (vv * qv).sum(axis=1) * p["shelfYieldRate"] + case_cnt * p["caseToyYieldGold"]
        return np.maximum(s, 1.5)

    def choose_si():
        res = np.zeros(N, dtype=int)
        if lv.max() >= ul["ocean"]:
            res[lv >= ul["ocean"]] = 1
        if lv.max() >= ul["magma"]:
            res[lv >= ul["magma"]] = 2
        if lv.max() >= ul["astral"]:
            res[lv >= ul["astral"]] = 3
        for si in (3, 2, 1):
            m = (res == si) & (gold < PRICES[si] * 2.5)
            res[m] = si - 1
        return res

    def pull(si, ch_key, due_mask):
        nonlocal gold, since_se, boxes, se_cnt, fakes
        ch = chd[ch_key]
        ser = SERIES[si]
        pr = PRICES[si]
        cost = pr * ch["priceMult"]
        idx = np.where(due_mask)[0]
        gold[idx] -= cost
        boxes[idx] += 1
        n = len(idx)
        if n == 0:
            return

        rate = p["seBase"][si] * ch["seMult"] * (1 + luck_lv[idx] * 0.05)
        pity_extra = np.where(since_se[idx] >= p["seSoftStart"], (since_se[idx] - p["seSoftStart"] + 1) * p["seSoftStep"], 0.0)
        hit_se = (since_se[idx] + 1 >= p["seHardCap"]) | (rng.random(n) < np.minimum(1.0, rate + pity_extra))
        r_se = idx[hit_se]
        if len(r_se):
            sid = SER_SE_INDEX_VAL = SER_SE[si]
            is_new = copies[r_se, sid] == 0
            copies[r_se, sid] += 1
            best_q[r_se, sid] = 4
            since_se[r_se] = 0
            se_cnt[r_se] += 1
            gold[r_se] += pr * p["seJackpotMult"]
            m_xp = np.zeros(N, dtype=bool); m_xp[r_se[is_new]] = True
            xp_gain(p["xpNewToy"] * 2, m_xp)
            m_xp[~m_xp] = False
            m_xp[r_se[~is_new]] = True
            xp_gain(10.0, m_xp)
            for ri in r_se:
                if sid not in shelf_idx[ri]:
                    e = np.where(shelf_idx[ri] < 0)[0]
                    if len(e) and len(e) <= wall_cap[ri] and np.sum(shelf_idx[ri] >= 0) < wall_cap[ri]:
                        shelf_idx[ri, e[0]] = sid

        r_non = idx[~hit_se]
        since_se[r_non] += 1
        if len(r_non):
            m = len(r_non)
            fake = rng.random(m) < ch["fakeProb"]
            f_r = r_non[fake]
            fakes[f_r] += 1
            vir = rng.random(len(f_r)) < 0.05
            gold[f_r[vir]] += cost * 4.0
            gold[f_r[~vir]] -= cost * 0.05

            n_r = r_non[~fake]
            if len(n_r):
                nw = len(n_r)
                w0 = p["qWeights"][0] + ch["qShift"]
                w2 = max(4, p["qWeights"][2] - ch["qShift"] * 0.8)
                ws = np.array([w0, p["qWeights"][1], w2, p["qWeights"][3], p["qWeights"][4]], dtype=float)
                u = rng.random(nw) * ws.sum()
                csum = np.cumsum(ws)
                qi = np.searchsorted(csum, u)
                qi = np.minimum(qi, 4)
                bw = ser["baseWeights"]
                rw = rng.random(nw) * (bw["N"] + bw["R"] + bw["SR"])
                rt = np.where(rw < bw["N"], 0, np.where(rw < bw["N"] + bw["R"], 1, 2))
                chosen = np.zeros(nw, dtype=int)
                for rk, pool in enumerate((SER_N[si], SER_R[si], SER_SR[si])):
                    mk = rt == rk
                    if np.any(mk):
                        chosen[mk] = pool[rng.integers(0, len(pool), size=int(mk.sum()))]
                pc = copies[n_r, chosen]
                is_new = pc == 0
                copies[n_r, chosen] = pc + 1
                best_q[n_r, chosen] = np.maximum(best_q[n_r, chosen], qi)
                qm = np.array(p["qCashMult"])[qi] + np.where((qi == 1) | (qi == 2), recycle_lv[n_r] * 0.035, 0.0)
                gold[n_r] += pr * qm
                gold[n_r[is_new]] += pr * p["newToyDiscoverMult"]
                mx = np.zeros(N, dtype=bool); mx[n_r[is_new]] = True
                xp_gain(p["xpNewToy"], mx)
                for k_i in range(nw):
                    ri = n_r[k_i]
                    tid = chosen[k_i]
                    in_shelf = tid in shelf_idx[ri]
                    if not in_shelf:
                        cnt_on = int(np.sum(shelf_idx[ri] >= 0))
                        if cnt_on < wall_cap[ri]:
                            shelf_idx[ri, cnt_on] = tid
                        else:
                            case_cnt[ri] += 1

        gold[:] = np.maximum(gold, 0.0)
        xp_gain(2.0, due_mask, from_box=True)

    t_now = 0.0
    dt = 0.5
    steps = int(minutes * 60 / dt)
    early_gps = 1.5
    for step in range(steps):
        t_now = (step + 1) * dt
        gold += gps() * dt
        if step % 120 == 119:
            box_win[:] = 0.0

        low = (gold < 60) & (gps() < 3.0) & (lv < 4)
        low_t = np.where(low, low_t + dt, 0.0)
        stall_cnt += (low_t >= 25).astype(int)
        low_t = np.where(low_t >= 25, 0.0, low_t)
        if early_gps == 1.5 and t_now >= 180:
            early_gps = float(gps().mean())

        # Auto machine
        a_int = np.maximum(0.09, p["autoBaseInterval"] * (p["autoStepFactor"] ** np.maximum(0, auto_lv - 1)))
        auto_cd -= dt
        for _ in range(int(min(8, np.max(dt / a_int)) + 1)):
            due = (auto_lv > 0) & (auto_cd <= 0)
            if not np.any(due):
                break
            si_v = choose_si()
            ch_k = "wholesale" if policy != "shady_manual" else "shady"
            for si in range(4):
                mk = due & (si_v == si)
                if np.any(mk):
                    pull(si, ch_k, mk)
            auto_cd[due] = np.maximum(auto_cd[due] + a_int[due], a_int[due] * 0.5)

        # Manual
        m_now = t_now / 60.0
        if policy == "active_grinder":
            act = True
        else:
            act = (m_now < 3) or (((m_now % 6.0) < 1.6) if float(auto_lv.mean()) >= 3 else ((m_now % 3.5) < 2.0))
        h_int = np.maximum(0.14, p["handBaseInterval"] * (p["handStepFactor"] ** hand_lv))
        man_cd -= dt
        for _ in range(int(min(6, np.max(dt / h_int)) + 1)):
            due = (man_cd <= 0)
            if act is not True:
                due = due & act
            if not np.any(due):
                break
            si_v = choose_si()
            ch_k = "shady" if policy == "shady_manual" else "official"
            for si in range(4):
                mk = due & (si_v == si) & (gold >= PRICES[si] * chd[ch_k]["priceMult"])
                if np.any(mk):
                    pull(si, ch_k, mk)
            man_cd[due] = np.maximum(man_cd[due] + h_int[due], h_int[due] * 0.5)

        # Shop upgrades
        shop_cd -= dt
        if np.any(shop_cd <= 0):
            shop_cd[shop_cd <= 0] = 1.0
            hc = np.floor(180 * (1.72 ** hand_lv))
            m1 = (hand_lv < 8) & (lv < 6) & (gold >= hc * 1.5)
            gold[m1] -= hc[m1]; hand_lv[m1] += 1
            xp_gain(p["xpUpgradeDone"], m1)

            ac = np.where(auto_lv == 0, p["autoUnlockCost"], np.floor(260 * (1.62 ** np.maximum(0, auto_lv - 1))))
            m2 = (auto_lv < 14) & (lv >= 3) & (gold >= ac * 1.35) & ~m1
            gold[m2] -= ac[m2]; auto_lv[m2] += 1
            xp_gain(p["xpUpgradeDone"], m2)

            m3 = (wall_cap < 8) & (gold >= 350) & ~m1 & ~m2
            gold[m3] -= 350; wall_cap[m3] += 1

            rc = np.floor(160 * (1.55 ** recycle_lv))
            m4 = (recycle_lv < 10) & (gold >= rc * 2) & ~m1 & ~m2
            gold[m4] -= rc[m4]; recycle_lv[m4] += 1
            xp_gain(p["xpUpgradeDone"], m4)

            lc = np.floor(210 * (1.6 ** luck_lv))
            m5 = (luck_lv < 10) & (gold >= lc * 2) & ~m1 & ~m2 & ~m4
            gold[m5] -= lc[m5]; luck_lv[m5] += 1

    res = {
        "lv": round(float(lv.mean()), 1),
        "boxes": round(float(boxes.mean()), 0),
        "se": round(float(se_cnt.mean()), 1),
        "se_per_100": round(float(se_cnt.sum() / max(1, boxes.sum()) * 100), 2),
        "fakes": round(float(fakes.mean()), 0),
        "stalls": int(stall_cnt.sum()),
        "gps_end": round(float(gps().mean()), 1),
        "early_gps": round(early_gps, 1),
        "gold_med": round(float(np.median(gold)), 0),
    }
    for k in ("chain", "magma", "astral", "prestige"):
        vals = unlock_time[k]
        reached = vals[vals < 900]
        res[k + "_min"] = round(float(np.median(reached)) if len(reached) > N * 0.4 else 99.0, 1)
    return res


def eval_all(p):
    return {k: run_sim(p, k, seed=100 + i * 17) for i, k in enumerate(("active_grinder", "idle_balanced", "shady_manual"))}


def score_a(p, s):
    a = s["active_grinder"]
    pen = 0.0
    for k, lo, hi in (("chain_min", 5, 12), ("magma_min", 10, 20), ("astral_min", 22, 38), ("prestige_min", 34, 56)):
        v = a[k]
        if v > 90:
            pen += 60
        elif v < lo:
            pen += (lo - v) * 8
        elif v > hi:
            pen += (v - hi) * 8
    for pol in s:
        pen += s[pol]["stalls"] * 100
    return pen


def main():
    p = copy.deepcopy(DEFAULTS)
    # Stage A: coordinate search on XP schedule
    best_s = eval_all(p)
    best = score_a(p, best_s)
    print(f"Start A score={best:.1f}", flush=True)
    for it in range(12):
        improved = False
        moves = [
            ("xpPerLevelBase", p["xpPerLevelBase"] * 1.15), ("xpPerLevelBase", p["xpPerLevelBase"] * 0.87),
            ("xpNewToy", max(4, p["xpNewToy"] - 3)), ("xpNewToy", p["xpNewToy"] + 3),
            ("xpBoxSoftCapPerMin", max(20, p["xpBoxSoftCapPerMin"] - 15)), ("xpBoxSoftCapPerMin", p["xpBoxSoftCapPerMin"] + 15),
            ("xpLevelGrowth", p["xpLevelGrowth"] + 0.015), ("xpLevelGrowth", p["xpLevelGrowth"] - 0.015),
        ]
        for k, v in moves:
            q = copy.deepcopy(p)
            q[k] = v
            ss = eval_all(q)
            sc = score_a(q, ss)
            if sc < best - 0.01:
                best, p, best_s, improved = sc, q, ss, True
                break
        if not improved or best < 1.0:
            break
    print(f"Stage A final score={best:.1f} unlocks chain={best_s['active_grinder']['chain_min']}m magma={best_s['active_grinder']['magma_min']}m astral={best_s['active_grinder']['astral_min']}m prestige={best_s['active_grinder']['prestige_min']}m stalls={best_s['active_grinder']['stalls']}", flush=True)

    # Stage B: SE scarcity
    def score_b(q):
        ss = eval_all(q)
        pen = score_a(q, ss) * 0.5
        for pol in ("active_grinder", "idle_balanced"):
            v = ss[pol]["se_per_100"]
            if v < 0.85: pen += (0.85 - v) * 120
            elif v > 1.5: pen += (v - 1.5) * 120
        return pen, ss

    b_best, b_s = score_b(p)
    for it in range(8):
        improved = False
        for scale in (0.85, 1.15, 0.92, 1.08):
            q = copy.deepcopy(p)
            q["seBase"] = [round(x * scale, 5) for x in q["seBase"]]
            sc, ss = score_b(q)
            if sc < b_best - 0.05:
                b_best, p, b_s, improved = sc, q, ss, True
                break
        if not improved:
            break
    print(f"Stage B score={b_best:.2f} SE/100 active={b_s['active_grinder']['se_per_100']} idle={b_s['idle_balanced']['se_per_100']} shady={b_s['shady_manual']['se_per_100']}", flush=True)

    # Stage C: shelf growth & economy tuning
    def score_c(q):
        ss = eval_all(q)
        b = ss["idle_balanced"]
        r = b["gps_end"] / max(1.0, b["early_gps"])
        pen = b_best
        if r < 4: pen += (4 - r) * 20
        elif r > 70: pen += (r - 70)
        for pol in ss:
            pen += ss[pol]["stalls"] * 100
        return pen, ss

    c_best, c_s = score_c(p)
    for it in range(6):
        improved = False
        for field, f in (("shelfYieldRate", 1.3), ("shelfYieldRate", 0.8), ("caseToyYieldGold", 1.3), ("caseToyYieldGold", 0.8)):
            q = copy.deepcopy(p)
            q[field] = q[field] * f
            sc, ss = score_c(q)
            if sc < c_best - 0.1:
                c_best, p, c_s, improved = sc, q, ss, True
                break
        if not improved:
            break
    print(f"Stage C score={c_best:.2f} gps_ratio={c_s['idle_balanced']['gps_end']/max(1,c_s['idle_balanced']['early_gps']):.1f}x stalls={[c_s[k]['stalls'] for k in c_s]}", flush=True)

    # Round numbers cleanly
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
    print("=== FINAL balance.json ===")
    print(json.dumps(fp, ensure_ascii=False))
    print("=== FINAL STATS (60min avg) ===")
    print(json.dumps(eval_all(fp), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
