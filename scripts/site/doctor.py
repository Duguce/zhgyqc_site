"""Check a local Qinglan project without publishing or replacing public/."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from site_checks import inspect_site

# The starter ships this file one level closer to the project root.
ROOT = next(p.parent for p in Path(__file__).resolve().parents if p.name == "scripts")


def diagnose(hugo, frameless):
    def run(*args):
        result = subprocess.run([hugo, *args], cwd=ROOT, capture_output=True, text=True)
        if result.returncode:
            raise ValueError((result.stderr or result.stdout).strip() or "Hugo failed")
        return result.stdout

    expected = (ROOT / ".hugo-version").read_text().strip()
    actual = run("version").strip()
    if not re.match(r"hugo v" + re.escape(expected) + r"(?:-\S+)?\+extended\s", actual):
        raise ValueError(f"Expected Hugo Extended {expected}. Found {actual}")
    print(f"✓ Hugo Extended {expected}")

    theme = ROOT / "themes/qinglan"
    version = (theme / "VERSION").read_text().strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Invalid themes/qinglan/VERSION")
    for file in ("theme.toml", "layouts/index.html", "LICENSE", "THIRD_PARTY_NOTICES.md"):
        if not (theme / file).is_file():
            raise ValueError(f"Missing themes/qinglan/{file}")
    config = json.loads(run("config", "--format", "json"))
    if "qinglan" not in config.get("theme", []):
        raise ValueError('Set theme = "qinglan" in config.toml')
    print(f"✓ Qinglan {version}")
    base = config.get("baseurl", "")
    url = urlsplit(base)
    if (url.scheme not in ("http", "https") or not url.hostname or url.username is not None
            or url.query or url.fragment or url.port == 0 or any(c.isspace() for c in base)):
        raise ValueError("Set baseURL to a full HTTP(S) site URL without credentials, query or fragment")
    if url.hostname == "example.org":
        print("• Replace the sample baseURL before publishing.")
    weather = config.get("params", {}).get("weather", {})
    if weather.get("enabled"):
        endpoint = weather.get("endpoint")
        if endpoint:
            api = urlsplit(endpoint)
            if api.scheme != "https" or not api.hostname or api.username or api.query or api.fragment:
                raise ValueError("Use an HTTPS weather endpoint without credentials, query or fragment")
        if not endpoint or (weather.get("allowedorigin") and
                            urlsplit(weather["allowedorigin"]).netloc != url.netloc):
            if not (ROOT / "api/weather.py").is_file():
                raise ValueError("Missing api/weather.py. Provide an endpoint or disable weather.")
            print("• Hosting must serve /api/weather. Static hosting needs an external endpoint.")

    with TemporaryDirectory(prefix="qinglan-") as temp:
        output = Path(temp).resolve() / "site"
        run("--minify", "--panicOnWarning", "--printPathWarnings", "--noBuildLock",
            "--destination", str(output))
        errors = set()
        pages = inspect_site(output, base.rstrip("/") + "/", errors, frameless)
        if "index.html" not in pages:
            errors.add("Missing homepage")
        if errors:
            raise ValueError("\n".join(sorted(errors)))
        print("✓ Configuration and theme build")
        print("✓ Weather settings" if weather.get("enabled") else "✓ Weather disabled")
        print(f"✓ {len(pages)} pages checked for structure, local links, images and assets")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hugo", default="hugo")
    parser.add_argument("--frameless", action="append", default=[], help="Custom pages without site navigation")
    args = parser.parse_args()
    try:
        diagnose(args.hugo, args.frameless)
    except (OSError, ValueError) as error:
        print(f"Qinglan check failed. {error}", file=sys.stderr)
        sys.exit(1)
