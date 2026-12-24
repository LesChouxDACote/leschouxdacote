#!/bin/sh
# The end-to-end suite (e2e/) against an application that already runs. Kedalia starts it through `atelier-dev e2e`,
# against the « Aperçu » of the conversation: E2E_BASE_URL is its address, E2E_CHROMIUM the browser of its image, and
# the keys and the test accounts are the ones of the application's Coolify settings. Arguments go to Playwright:
# `scripts/e2e.sh compte` runs one file. On a developer's machine: `yarn test:e2e` (e2e/README.md).
set -u
cd "$(dirname "$0")/.." || exit 1

refuse() {
  echo "e2e: $1" >&2
  exit 1
}

[ -n "${E2E_BASE_URL:-}" ] || refuse "E2E_BASE_URL is missing: the address of the running application"
# the suite publishes, books and deletes for real: on the dev project (README.md, « Firebase »), never on production's
[ "${NEXT_PUBLIC_FIREBASE_PROJECT:-}" = les-choux-da-cote ] ||
  refuse "NEXT_PUBLIC_FIREBASE_PROJECT is not the dev project (les-choux-da-cote): nothing was run"
# without them the suite skips most of its tests and still ends green
missing=
for name in TEST_BUYER_EMAIL TEST_BUYER_PASSWORD TEST_PRODUCER_EMAIL TEST_PRODUCER_PASSWORD; do
  eval "value=\${$name:-}"
  [ -n "$value" ] || missing="$missing $name"
done
[ -z "$missing" ] || refuse "missing test accounts, to add to the application's variables in Coolify:$missing"

# the repository's own yarn (yarnPath), like scripts/dev.sh
yarn=$(sed -n 's/^yarnPath: *//p' .yarnrc.yml)
export HUSKY=0
[ -d e2e/node_modules ] || node "$yarn" --cwd e2e install --immutable || exit 1
exec node "$yarn" --cwd e2e run playwright test "$@"
