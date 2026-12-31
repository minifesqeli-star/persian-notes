#!/usr/bin/env python3
"""Activate a public Android release only after verifying owner-signed APK."""
import hashlib,json,os,re,subprocess,sys,tempfile
from pathlib import Path
if len(sys.argv)!=3:raise SystemExit("usage: activate-android-release.py VERIFIED_APK ABSOLUTE_RELEASE_DIRECTORY")
apk=Path(sys.argv[1]).resolve();directory=Path(sys.argv[2])
if not directory.is_absolute() or not apk.is_file():raise SystemExit("Expected APK and absolute release directory")
expected="0dcf487c8c288cf1d273b9a0296ca175d58f1a4e40aa8743687863d6cc097420"
cert=subprocess.check_output(["apksigner","verify","--verbose","--print-certs",str(apk)],text=True)
if not re.search(r"^Number of signers: 1$",cert,re.M) or not re.search(r"certificate SHA-256 digest: "+expected+r"$",cert,re.M):raise SystemExit("Unexpected signing certificate")
badging=subprocess.check_output(["aapt","dump","badging",str(apk)],text=True)
m=re.search(r"^package: name='ir\.sampastudy\.sampa_consulting_native' versionCode='([0-9]+)' versionName='([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})'",badging,re.M)
if not m or not re.search(r"^native-code: 'arm64-v8a'$",badging,re.M):raise SystemExit("Unexpected package or ABI")
code,version=int(m[1]),m[2];name=f"SamPa-Consulting-{version}-arm64.apk"
data=apk.read_bytes();digest=hashlib.sha256(data).hexdigest()
manifest={"version":version,"versionCode":code,"bytes":len(data),"sha256":digest,"downloadPath":"/downloads/consulting/"+name}
directory.mkdir(parents=True,exist_ok=True)
current=directory/"latest.json"
if current.exists():
 old=json.loads(current.read_text())
 if old["versionCode"]>code or old["versionCode"]==code and old["sha256"]!=digest:raise SystemExit("Release downgrade or conflicting same code refused")
def atomic_write(path,content):
 fd,tmp=tempfile.mkstemp(prefix=".release-",dir=directory)
 try:
  with os.fdopen(fd,"wb") as stream:stream.write(content);stream.flush();os.fsync(stream.fileno())
  os.chmod(tmp,0o644);os.replace(tmp,path)
 finally:
  if os.path.exists(tmp):os.unlink(tmp)
atomic_write(directory/name,data)
atomic_write(current,(json.dumps(manifest,ensure_ascii=False)+"\n").encode())
print(json.dumps(manifest,ensure_ascii=False))
