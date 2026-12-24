#!/bin/sh
# Publishes the site: commits the working tree and pushes to GitHub, where
# Actions rebuilds and deploys it. Works with macOS /bin/sh and Linux.
set -eu

cd "$(dirname "$0")"

# The deployment workflow runs on master.
if [ "$(git symbolic-ref --quiet --short HEAD)" != "master" ]; then
  echo "Publish from the master branch."
  exit 1
fi

# Reject local material before touching the index. --staged is opt-in.
case "${1:-}" in
  --staged) shift; python3 -m scripts.site.publication --staged ;;
  *) python3 -m scripts.site.publication --stage ;;
esac
git diff --cached --check
if git diff --cached --quiet; then
  echo "No new changes to commit; pushing existing commits."
else
  git status --short
  git commit -m "${1:-Update site on $(date '+%Y-%m-%d %H:%M:%S')}"
fi
git push origin master
