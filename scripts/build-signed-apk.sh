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
cat >> android/app/build.gradle <<'GRADLE'

android {
    signingConfigs {
        konstaPermanent {
            storeFile file(System.getenv('KONSTA_KEYSTORE'))
            storePassword System.getenv('KONSTA_KEYSTORE_PASSWORD')
            keyAlias 'konstantinovsk'
            keyPassword System.getenv('KONSTA_KEYSTORE_PASSWORD')
            storeType 'PKCS12'
        }
    }
    buildTypes {
        release { signingConfig signingConfigs.konstaPermanent }
    }
}
GRADLE
(cd android && ./gradlew --no-daemon :app:assembleRelease)
verifier=$(find "$ANDROID_HOME/build-tools" -name apksigner -type f | sort -V | tail -1)
[[ -n "$verifier" ]]
apk=android/app/build/outputs/apk/release/app-release.apk
certs=$("$verifier" verify --print-certs "$apk")
actual=$(printf '%s\n' "$certs" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' | tr '[:upper:]' '[:lower:]')
[[ "$actual" == "$expected" ]] || { echo 'APK подписан неверным ключом'; exit 1; }
mkdir -p output
cp "$apk" "output/Konstantinovsk-RU-0.1.0-alpha.${GITHUB_RUN_NUMBER:-local}.apk"
