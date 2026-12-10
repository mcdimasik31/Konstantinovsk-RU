#!/usr/bin/env bash
set -euo pipefail
version=$(node -p "require('./package.json').version")
if [[ "$version" != 1.0.0 ]] || ! grep -Fxq "export const APP_STAGE='Release';" src/technicalLogic.ts; then
  echo 'Публикация 1.0.0 не запрошена для этой версии.'
  exit 0
fi
tag=v1.0.0
if gh release view "$tag" --json isDraft,tagName --repo "$GITHUB_REPOSITORY" >/dev/null 2>&1; then
  echo 'Выпуск уже существует. Не изменяем опубликованный выпуск или черновик.'
  exit 0
fi
[[ "$GITHUB_REF" == 'refs/heads/squircle-pro-0.9.30' ]]
[[ "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/squircle-pro-0.9.30" --jq .object.sha)" == "$GITHUB_SHA" ]] || { echo 'Появился более новый коммит; этот APK не публикуется.'; exit 1; }
[[ -n "$EXPO_PUBLIC_SUPABASE_URL" && "$EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY" == sb_publishable_* ]] || { echo 'Нельзя публиковать гостевую сборку: настройте Supabase.'; exit 1; }
if gh api "repos/$GITHUB_REPOSITORY/git/ref/tags/$tag" >/dev/null 2>&1; then
  echo 'Тег уже существует; не переносим его.'
  exit 1
fi
cd release-output
sha256sum --check SHA256SUMS.txt
python3 - <<'PY'
import os,json,pathlib
p=json.loads(pathlib.Path("build-info.json").read_text())
assert p["commit"]==os.environ["GITHUB_SHA"]
assert p["version"]=="1.0.0" and p["stage"]=="Release"
assert p["package"]=="ru.konstantinovsk.social"
assert p["versionCode"]==int(os.environ["GITHUB_RUN_NUMBER"])
assert p["filename"]=="Konstantinovsk-RU-1.0.0.apk"
assert pathlib.Path(p["filename"]).stat().st_size==p["bytes"]
PY
cd ..
# Build has already verified the permanent signing certificate; the checksum binds the downloaded artifact.
# Keep a stable download alias in every published release.
cp release-output/Konstantinovsk-RU-1.0.0.apk release-output/Konstantinovsk-RU.apk
gh release create "$tag" --repo "$GITHUB_REPOSITORY" --target "$GITHUB_SHA" --draft --title "КОНСТАНТИНОВСК.RU 1.0.0" --notes-file docs/RELEASE_1.0.0.md release-output/Konstantinovsk-RU-1.0.0.apk release-output/SHA256SUMS.txt release-output/build-info.json release-output/Konstantinovsk-RU.apk
gh release edit "$tag" --repo "$GITHUB_REPOSITORY" --draft=false --latest
gh release view "$tag" --repo "$GITHUB_REPOSITORY" --json url,isDraft,tagName
