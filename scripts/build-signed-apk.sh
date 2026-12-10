#!/usr/bin/env bash
set -euo pipefail
: "${ANDROID_SIGNING_JSON:?Добавьте секрет ANDROID_SIGNING_JSON}"
: "${ANDROID_HOME:?Android SDK не найден}"
export KONSTA_KEYSTORE="$(mktemp --suffix=.p12)"
trap 'rm -f "$KONSTA_KEYSTORE"' EXIT
chmod 600 "$KONSTA_KEYSTORE"
# Пароль не печатается, секрет не сохраняется в исходниках.
KONSTA_KEYSTORE_PASSWORD="$(python3 - <<'PY'
import os,json,base64,pathlib
s=json.loads(os.environ['ANDROID_SIGNING_JSON'])
pathlib.Path(os.environ['KONSTA_KEYSTORE']).write_bytes(base64.b64decode(s['keystore'],validate=True))
print(s['password'])
PY
)"
export KONSTA_KEYSTORE_PASSWORD
printf '::add-mask::%s\n' "$KONSTA_KEYSTORE_PASSWORD"
unset ANDROID_SIGNING_JSON
expected=e5d01063b67a8a82a6b1dbeeb6d2ca025e19c0e31776499258563e0537bc02c7
actual=$(keytool -exportcert -alias konstantinovsk -keystore "$KONSTA_KEYSTORE" -storetype PKCS12 -storepass:env KONSTA_KEYSTORE_PASSWORD | sha256sum | cut -d' ' -f1)
[[ "$actual" == "$expected" ]] || { echo 'Неверный ключ подписи'; exit 1; }
# Gradle уже собрал APK без доступа к постоянному ключу.
verifier=$(find "$ANDROID_HOME/build-tools" -name apksigner -type f | sort -V | tail -1)
[[ -n "$verifier" && -x "$verifier" ]] || { echo 'apksigner не найден'; exit 1; }
apk=android/app/build/outputs/apk/release/app-release.apk
[[ -s "$apk" ]] || { echo 'Gradle не создал APK'; exit 1; }
mkdir -p output
version=$(node -p "require('./package.json').version")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo 'Неверный номер версии'; exit 1; }
out="output/Konstantinovsk-RU-${version}-beta.${GITHUB_RUN_NUMBER:-local}.apk"
# apksigner заменяет предыдущую подпись, не изменяя постоянный ключ.
"$verifier" sign --ks "$KONSTA_KEYSTORE" --ks-type PKCS12 \
  --ks-key-alias konstantinovsk --ks-pass env:KONSTA_KEYSTORE_PASSWORD \
  --key-pass env:KONSTA_KEYSTORE_PASSWORD --out "$out" "$apk"
unset KONSTA_KEYSTORE_PASSWORD
certs=$("$verifier" verify --verbose --print-certs "$out")
printf '%s\n' "$certs"
# Проверяем отпечаток сертификата во всех поддерживаемых форматах SDK.
if ! printf '%s\n' "$certs" | python3 scripts/verify-apk-cert.py "$expected"; then
  rm -f "$out"
  echo 'APK не прошёл проверку постоянной подписи'
  exit 1
fi
echo "Постоянная подпись подтверждена: $expected"
