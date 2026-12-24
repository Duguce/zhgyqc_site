"""Check proposed paths. Only the explicit --stage mode updates the index."""
import argparse
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
LIMIT = 8 * 1024**2
LOCAL = {".audit", ".local-assets", ".cache", "node_modules", "playwright-report",
         "test-results", "artifacts", "playground", "__pycache__"}
SCRATCH = re.compile(r"^(screenshot|screen shot|experiment|preview|debug|draft|temp|tmp|scratch)(?:[-_. ]|$)", re.I)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def paths(*args):
    return {os.fsdecode(x) for x in git(*args).split(b"\0") if x}


def review(name, size, staged):
    path = Path(name)
    if LOCAL.intersection(path.parts) or path.parts[0] in {"public", "dist"} or name.startswith("resources/_gen/"):
        return "local output or archive"
    if path.suffix.lower() in {".log", ".blend", ".blend1", ".tmp", ".bak", ".trace", ".har"}:
        return "process file"
    if not staged:
        if size > LIMIT:
            return "large new file"
        if (any(SCRATCH.match(part) for part in path.parts)
                or path.suffix.lower() in {".zip", ".mov", ".mp4", ".gltf", ".glb", ".psd"}
                or (path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
                    and (len(path.parts) == 1 or path.stem.lower().startswith(("capture-", "codex-clipboard-"))))):
            return "possible experiment or capture"


def preflight(staged):
    base = ["diff", "--cached" if staged else "HEAD", "--no-renames", "--name-only", "-z"]
    changed = paths(*base)
    added = paths(*base, "--diff-filter=A")
    if not staged:
        added |= paths("ls-files", "--others", "--exclude-standard", "-z")
        changed |= added
        # Include pending index reversions before freezing the reviewed scope.
        changed |= paths("diff", "--cached", "--no-renames", "--name-only", "-z")
    failures = []
    for name in sorted(changed):
        print(f"  {name!r}")
        if name not in added:
            continue
        size = int(git("cat-file", "-s", ":" + name)) if staged else (ROOT / name).lstat().st_size
        reason = review(name, size, staged)
        if reason:
            failures.append(f"{name!r} ({reason})")
    if failures:
        sys.exit("Review before publishing. Exclude local files and use --staged for intentional assets.\n"
                 + "\n".join(failures))
    # Check authored assets only when their inputs or outputs changed. In
    # staged mode the verifier must see exactly the inputs being committed.
    def art(name):
        return name.startswith(("scripts/xiaoman/", "assets/models/xiaoman/", "assets/xiaoman/",
                                "themes/qinglan/assets/js/weather/"))
    sys.stdout.flush()
    if any(map(art, changed)):
        if staged and any(map(art, paths("diff", "--name-only", "-z") |
                              paths("ls-files", "--others", "--exclude-standard", "-z"))):
            sys.exit("Unstaged art inputs. Reconcile the asset working tree before verification.")
        subprocess.run(["make", "audit-assets", "check-xiaoman-assets"], cwd=ROOT, check=True)
    return changed


def stage(changed):
    # Scope add to the paths inspected above, even if another program writes
    # a new file while the model check runs.
    if changed:
        data = b"".join(os.fsencode(name) + b"\0" for name in sorted(changed))
        subprocess.run(["git", "--literal-pathspecs", "add", "-A", "--pathspec-from-file=-",
                        "--pathspec-file-nul"], input=data, cwd=ROOT, check=True)
    if paths("diff", "--cached", "--no-renames", "--name-only", "-z") - changed:
        sys.exit("The index contains additional paths. Review the staged changes before publishing.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--staged", action="store_true")
    mode.add_argument("--stage", action="store_true")
    args = parser.parse_args()
    approved = preflight(args.staged)
    if args.stage:
        stage(approved)
