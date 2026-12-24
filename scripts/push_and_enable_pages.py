import subprocess, os, json, urllib.request, urllib.error
from pathlib import Path

root = Path(__file__).resolve().parent.parent
os.chdir(root)

def run(cmd, timeout=120, extra_env=None):
    env = {**os.environ, 'GCM_INTERACTIVE': 'never', 'GIT_TERMINAL_PROMPT': '0'}
    if extra_env:
        env.update(extra_env)
    p = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout, env=env)
    return p.returncode, p.stdout.strip(), p.stderr.strip()

# Ensure git repo is rooted at critter-packs (isolated from parent workspace repo!)
rc, out, err = run(['git', 'rev-parse', '--show-toplevel'])
if rc != 0 or Path(out).resolve() != root.resolve():
    print('Initializing independent git repo in critter-packs...')
    rc, out, err = run(['git', 'init', '-b', 'main'])
    print('git init:', rc, out)
else:
    print('Already its own repo at:', out)

rc, out, _ = run(['git', 'rev-parse', '--show-toplevel'])
assert Path(out).resolve() == root.resolve(), f'Wrong git root: {out}'
run(['git', 'config', 'user.name', 'Brian-Lin-C'])
run(['git', 'config', 'user.email', 'Brian-Lin-C@users.noreply.github.com'])

# Remove existing origin if any
run(['git', 'remote', 'remove', 'origin'])
run(['git', 'remote', 'add', 'origin', 'https://github.com/Brian-Lin-C/blind-box-fever.git'])

run(['git', 'add', '-A'])
rc, staged, _ = run(['git', 'diff', '--cached', '--name-only'])
files = staged.splitlines()
print('Staged files count:', len(files))
bad = [f for f in files if f.startswith('art_raw/') or f.startswith('node_modules/') or f.startswith('../') or f.startswith('dist/')]
assert not bad, f'Forbidden staged files: {bad[:5]}'
assert 'src/App.tsx' in files and 'package.json' in files and '.github/workflows/deploy.yml' in files

run(['git', 'commit', '-m', 'feat: Blind Box Fever v1 — 6 series blind box idle collection game'])
rc, push_out, push_err = run(['git', 'push', '-u', 'origin', 'main'], timeout=240)
print('PUSH rc=', rc)
print('push stdout:', push_out[-400:])
if rc != 0:
    print('push stderr:', push_err[-600:])
    raise SystemExit('git push failed')

# Get token in memory for Pages API (never print token)
env = {**os.environ, 'GCM_INTERACTIVE': 'never', 'GIT_TERMINAL_PROMPT': '0'}
cp = subprocess.run(['git', 'credential', 'fill'], input='protocol=https\nhost=github.com\n\n', capture_output=True, text=True, timeout=15, env=env)
creds = dict(line.split('=', 1) for line in cp.stdout.splitlines() if '=' in line)
token = creds.get('password', '')

def api(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        'Authorization': f'Bearer {token}',
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'blind-box-fever-deploy',
        'Content-Type': 'application/json',
    })
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            txt = resp.read().decode()
            return resp.status, json.loads(txt) if txt else {}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()

PAGES_URL = 'https://brian-lin-c.github.io/blind-box-fever/'
s, body = api('POST', 'https://api.github.com/repos/Brian-Lin-C/blind-box-fever/pages', {'build_type': 'workflow'})
print('Create Pages status:', s)
if s == 409 or s == 422:
    s2, b2 = api('PUT', 'https://api.github.com/repos/Brian-Lin-C/blind-box-fever/pages', {'build_type': 'workflow'})
    print('Update Pages status:', s2)
    if s2 >= 400:
        print('Update Pages body:', str(b2)[:300])
elif s >= 400:
    print('Create Pages body:', str(body)[:300])

s3, b3 = api('PATCH', 'https://api.github.com/repos/Brian-Lin-C/blind-box-fever', {'homepage': PAGES_URL, 'has_pages': True})
print('Repo homepage patch status:', s3)

# Trigger workflow dispatch or check run status
s4, b4 = api('POST', 'https://api.github.com/repos/Brian-Lin-C/blind-box-fever/actions/workflows/deploy.yml/dispatches', {'ref': 'main'})
print('Workflow dispatch status:', s4, '(204=triggered)')
