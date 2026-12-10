#!/usr/bin/env python3
"""Verify signed artifact metadata. The signature itself is checked by build-signed-apk.sh."""
import hashlib
import json
import os
import pathlib
import re
import subprocess

root=pathlib.Path("output")
apks=list(root.glob("*.apk"))
assert len(apks)==1, "Expected exactly one signed APK"
apk=apks[0]
version=json.loads(pathlib.Path("package.json").read_text())["version"]
config=json.loads(pathlib.Path("app.json").read_text())["expo"]
expected_code=os.environ["GITHUB_RUN_NUMBER"]
assert apk.name==f"Konstantinovsk-RU-{version}-beta.{expected_code}.apk", "Unexpected APK filename"
tools=list(pathlib.Path(os.environ["ANDROID_HOME"]).glob("build-tools/*/aapt"))
assert tools, "Android aapt is missing"
def tool_version(p):
    return tuple(int(n) for n in re.findall(r"\d+",p.parent.name))
aapt=max(tools,key=tool_version)
badging=subprocess.check_output([str(aapt),"dump","badging",str(apk)],text=True)
line=next((v for v in badging.splitlines() if v.startswith("package: ")), "")
fields=dict(re.findall(r"(\w+)='([^']*)'",line))
assert fields.get("name")==config["android"]["package"], "APK package mismatch"
assert fields.get("versionName")==version, "APK versionName mismatch"
assert fields.get("versionCode")==expected_code, "APK versionCode mismatch"
with apk.open("rb") as f:
    digest=hashlib.file_digest(f,"sha256").hexdigest()
info={"version":version,"stage":"Beta","package":fields["name"],"versionCode":int(expected_code),"commit":os.environ["GITHUB_SHA"],"filename":apk.name,"sha256":digest,"bytes":apk.stat().st_size,"distribution":"test-artifact"}
(root/"build-info.json").write_text(json.dumps(info,ensure_ascii=False,indent=2)+"\n")
(root/"SHA256SUMS.txt").write_text(f"{digest}  {apk.name}\n")
print(json.dumps(info,ensure_ascii=False))
