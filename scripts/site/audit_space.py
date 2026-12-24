"""Report old preview output. This command never deletes anything."""
import argparse
import os
from pathlib import Path


def candidates(root, keep):
    # Only recognise reproducible output. Never follow symlinks, treat a
    # whole run as disposable, or include tools, originals and local scripts.
    if root.is_symlink() or not root.is_dir():
        return
    groups = sorted((d for d in root.iterdir() if d.is_dir() and not d.is_symlink()),
                    key=lambda p: p.stat().st_mtime, reverse=True)
    for group in groups[keep:]:
        size = 0
        for directory, dirs, files in os.walk(group):
            dirs[:] = [d for d in dirs if d not in {"browsers", "node_modules", "tools", ".git", ".local-assets"}]
            for name in files:
                file = Path(directory) / name
                if not file.is_symlink() and file.suffix.lower() in {".log", ".png", ".mp4", ".webm", ".html"}:
                    size += file.stat().st_size
        if size:
            yield group, size


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--keep", type=int, default=3)
    args = parser.parse_args()
    if args.keep < 0:
        parser.error("--keep cannot be negative")
    rows = sorted(candidates(Path(".audit"), args.keep), key=lambda row: -row[1])
    for path, size in rows:
        print(f"{size / 2**20:9.1f} MiB  {path}")
    print(f"Review only. {sum(size for _, size in rows) / 2**30:.2f} GiB of possible old reports and previews. No files removed.")
