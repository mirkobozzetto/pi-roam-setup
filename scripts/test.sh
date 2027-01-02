#!/bin/bash
# Runs the repository's checks in a temporary copy: nothing is installed or written here, but the screenshots `shots`
# is asked for.
#   check           TypeScript, Biome where it is found, and pi-roam plugin check
#   unit            the plugins' own rules, and setup/
#   e2e [folder]    a throwaway Pi Roam with its page in a headless Chromium: every folder, or one (`test`: the five together)
#   shots [folder]  e2e, then its screenshots replace those in docs/
# Uses the Node and the Pi Roam of the installed Mac app, or the packages of the node_modules PI_ROAM_MODULES names.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
if [[ -n ${PI_ROAM_MODULES:-} ]]; then
	modules=$(cd "$PI_ROAM_MODULES" && pwd)
	node=$(command -v node)
else
	runtime=$(ls -td "$HOME/Library/Application Support/Pi/runtime/"*/ | head -1)
	modules="${runtime%/}/pi-roam/node_modules"
	node="${runtime%/}/node/bin/node"
fi
export PATH="$modules/.bin:$PATH" NODE_NO_WARNINGS=1
folders=(project-picker github-account usage-gauge requests zones answer-look history-keys paste-text session-tabs chat-images free-answer account-switch pinned-requests test)

work=$(mktemp -d "${TMPDIR:-/tmp}/pirouette.XXXXXX")
export SHOTS_DIR="$work/.shots"
trap 'rm -r "${work:?}"' EXIT
cd "$here"
git ls-files -z --cached --others --exclude-standard | while IFS= read -r -d '' file; do
	[[ -f $file ]] && printf '%s\0' "$file"
done | tar -c --null -T - -f - | tar -x -C "$work"
ln -s "$modules" "$work/node_modules"
cd "$work"

e2e() {
	local files=()
	for folder in "$@"; do files+=("$([[ $folder == test ]] && echo test || echo "$folder/test")/*.e2e.ts"); done
	PI_ROAM_BROWSER_TESTS=1 "$node" --import @earendil-works/pi-roam/v1/testing/register --import ./test/neutral.ts \
		--test --test-force-exit --test-concurrency=2 --test-timeout="${E2E_TIMEOUT:-180000}" ${E2E_ONLY:+--test-name-pattern="$E2E_ONLY"} "${files[@]}"
}

command=${1:-unit}
[[ $# -gt 0 ]] && shift
case $command in
	check)
		tsc -p .
		if command -v biome >/dev/null; then biome check --error-on-warnings .; else echo "biome: not found, skipped"; fi
		"$node" "$modules/@earendil-works/pi-roam/dist/pi-roam.js" plugin check .
		;;
	unit)
		"$node" --test --test-timeout=60000 "*/test/*.test.ts" "setup/**/*.test.mjs" "scripts/*.test.mjs"
		python3 -m unittest discover -s setup -p "*_test.py"
		;;
	e2e) e2e "${@:-${folders[@]}}" ;;
	shots)
		e2e "${@:-${folders[@]}}"
		for folder in "$SHOTS_DIR"/*; do
			docs="$here/$(basename "$folder")/docs"
			[[ $folder == */together ]] && docs="$here/docs"
			mkdir -p "$docs"
			# Only the pictures its README shows.
			for picture in "$folder"/*.png; do
				if grep -q "docs/$(basename "$picture")" "$(dirname "$docs")/README.md"; then cp "$picture" "$docs/"; fi
			done
		done
		;;
	*) sed -n '2,8p' "$0" >&2 && exit 64 ;;
esac
