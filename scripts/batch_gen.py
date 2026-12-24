"""Batch image generation orchestrator using the plugin's launcher + watcher with pythonw."""
import json
import subprocess
import sys
from pathlib import Path

PLUGIN_ROOT = Path(r"C:/Users/LC/AppData/Roaming/kimi-desktop/daimon-share/daimon/runtime/kimi-code/home/plugins/managed/image_generation")
PYTHONW = r"C:\Users\LC\AppData\Roaming\kimi-desktop\daimon-bundle\runtime\python\cpython-3.12\pythonw.exe"
LAUNCHER = PLUGIN_ROOT / "scripts" / "image_generation_launch.py"
WATCHER = PLUGIN_ROOT / "scripts" / "image_generation_watch.py"
TOOL = PLUGIN_ROOT / "scripts" / "image_generation_tool.py"


def run_cmd_capture(args):
    p = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return p.returncode, p.stdout, p.stderr


def launch_job(job, report_dir: Path):
    out = Path(job["output"])
    out.parent.mkdir(parents=True, exist_ok=True)
    args = [
        PYTHONW, "-u", str(LAUNCHER), "generate",
        "--description", job["description"],
        "--size", job.get("size", "1024x1536"),
        "--background", job.get("background", "opaque"),
        "--output", str(out),
    ]
    for ref in job.get("refs", []):
        args += ["--reference-image", ref]
    rc, stdout, stderr = run_cmd_capture(args)
    log_file = None
    pid_file = None
    for line in stdout.splitlines():
        if line.startswith("Job log:"):
            log_file = line.split(":", 1)[1].strip()
        elif line.startswith("Job PID file:"):
            pid_file = line.split(":", 1)[1].strip()
    return {"name": job["name"], "log": log_file, "pid": pid_file, "out": str(out), "launch_out": stdout, "launch_err": stderr}


def find_existing(out_str: str) -> Path | None:
    out = Path(out_str)
    for cand in [out, out.with_suffix(".png"), out.with_suffix(".jpg"), out.with_suffix(".jpeg")]:
        if cand.exists() and cand.stat().st_size > 10000:
            return cand
    return None


def upload_ref(local_path: str) -> str:
    rc, stdout, stderr = run_cmd_capture([
        PYTHONW, "-u", str(TOOL), "image-to-url", "--image-path", local_path
    ])
    for line in stdout.splitlines():
        line = line.strip()
        if line.startswith("https://"):
            return line.split()[0]
    raise RuntimeError(f"image-to-url failed for {local_path}: {stdout}\n{stderr}")


def run_batch(jobs, batch_size=16):
    pending = []
    skipped = []
    for job in jobs:
        if find_existing(job["output"]):
            skipped.append(job["name"])
        else:
            pending.append(job)
    print(f"Skipped {len(skipped)} existing images", flush=True)
    succeeded = []
    failed = []

    for b_start in range(0, len(pending), batch_size):
        chunk = pending[b_start:b_start + batch_size]
        report_dir = Path(chunk[0]["output"]).parent / "_job_logs"
        report_dir.mkdir(parents=True, exist_ok=True)
        print(f"=== Launching batch of {len(chunk)} jobs ===", flush=True)
        launched = []
        for job in chunk:
            info = launch_job(job, report_dir)
            launched.append(info)
            print(f"LAUNCHED {info['name']}: log={info['log']} err={info['launch_err'][:100]}", flush=True)

        print("=== Starting watchers ===", flush=True)
        procs = []
        for info in launched:
            wout_path = report_dir / f"{info['name']}_watch.txt"
            wout = open(wout_path, "w", encoding="utf-8")
            if not info["log"] or not info["pid"]:
                wout.write(f"No log/pid returned. launch_out={info['launch_out']} err={info['launch_err']}")
                wout.close()
                failed.append(info["name"])
                continue
            p = subprocess.Popen(
                [PYTHONW, "-u", str(WATCHER),
                 "--log-file", info["log"],
                 "--pid-file", info["pid"],
                 "--interval-seconds", "15"],
                stdout=wout, stderr=subprocess.STDOUT,
            )
            procs.append((info, p, wout, wout_path))

        for info, p, wout, wout_path in procs:
            p.wait()
            wout.close()
            found = find_existing(info["out"])
            if p.returncode == 0 and found:
                print(f"OK {info['name']} -> {found}", flush=True)
                succeeded.append((info["name"], str(found)))
            else:
                tail = ""
                try:
                    tail = Path(wout_path).read_text(encoding="utf-8", errors="replace")[-500:]
                except Exception:
                    pass
                print(f"FAIL {info['name']}: {tail}", flush=True)
                failed.append(info["name"])

    summary = {"succeeded": succeeded, "failed": failed, "skipped": skipped}
    print("=== BATCH SUMMARY ===", flush=True)
    print(json.dumps(summary, ensure_ascii=False), flush=True)
    return summary


if __name__ == "__main__":
    spec_path = sys.argv[1]
    jobs = json.loads(Path(spec_path).read_text(encoding="utf-8"))
    run_batch(jobs, batch_size=14)
