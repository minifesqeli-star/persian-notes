"""Apply to generated Android shell, explicitly opt-in. No secrets read/printed.
The client configuration JSON must be provided by the release owner; no
credential acquisition, signing, deployment or provider test is performed."""
from pathlib import Path
import os,json,shutil,sys,xml.etree.ElementTree as ET
if len(sys.argv) not in (3,4) or (len(sys.argv)==4 and sys.argv[3] not in ("--compile-only","--owner-test")):raise SystemExit("usage: install-android-push.py GENERATED_FLUTTER_PROJECT APPROVED_CLIENT_CONFIG_JSON [--compile-only|--owner-test]")
compile_only=len(sys.argv)==4 and sys.argv[3]=="--compile-only"
owner_test=len(sys.argv)==4 and sys.argv[3]=="--owner-test"
flags={
    "compile":os.environ.get("SAMPA_NATIVE_PUSH_COMPILE_ONLY")=="true",
    "owner":os.environ.get("SAMPA_NATIVE_PUSH_OWNER_TEST")=="true",
    "release":os.environ.get("SAMPA_NATIVE_PUSH_RELEASE_APPROVED")=="true",
}
expected="compile" if compile_only else "owner" if owner_test else "release"
if not flags[expected] or sum(flags.values())!=1:raise SystemExit("Exactly one matching shell-preparation approval is required; owner/compile modes cannot activate release")
root=Path(sys.argv[1]).resolve();config=Path(sys.argv[2]).resolve()
if not config.is_file():raise SystemExit("Approved Firebase client configuration missing")
package="ir.sampastudy.sampa_consulting_native"
data=json.loads(config.read_text())
if not any(c.get("client_info",{}).get("android_client_info",{}).get("package_name")==package for c in data.get("client",[])):raise SystemExit("Client configuration package mismatch")
if any(k in data for k in ("private_key","client_email")):raise SystemExit("Server credentials must never be embedded")
android=root/"android";app=android/"app";main=app/"src/main";source=Path(__file__).parent/"android"
settings=android/"settings.gradle.kts";build=app/"build.gradle.kts"
if not settings.is_file() or not build.is_file():raise SystemExit("Expected generated Kotlin Gradle shell")
s=settings.read_text();b=build.read_text()
if "com.google.gms.google-services" in s or "firebase-messaging" in b:raise SystemExit("Push shell already modified; review rather than reapply")
s=s.replace("plugins {",'plugins {\n    id("com.google.gms.google-services") version "4.4.4" apply false',1)
b=b.replace("plugins {",'plugins {\n    id("com.google.gms.google-services")',1)
b=b.replace("minSdk = flutter.minSdkVersion", "minSdk = maxOf(flutter.minSdkVersion, 24)")
b+='\n dependencies {\n    implementation(platform("com.google.firebase:firebase-bom:35.0.2"))\n    implementation("com.google.firebase:firebase-messaging")\n    implementation("com.google.android.gms:play-services-base:18.11.1")\n }\n'
settings.write_text(s);build.write_text(b);shutil.copyfile(config,app/"google-services.json");os.chmod(app/"google-services.json",0o600)
kotlin=main/"kotlin"/Path(*package.split("."));kotlin.mkdir(parents=True,exist_ok=True)
for f in ("MainActivity.kt","SampaMessagingService.kt"):shutil.copyfile(source/f,kotlin/f)
drawable=main/"res/drawable";drawable.mkdir(parents=True,exist_ok=True);shutil.copyfile(source/"sampa_notification.xml",drawable/"sampa_notification.xml")
manifest=main/"AndroidManifest.xml";ns="http://schemas.android.com/apk/res/android";ET.register_namespace("android",ns);a=lambda key:"{"+ns+"}"+key
tree=ET.parse(manifest);m=tree.getroot();application=m.find("application")
ET.SubElement(m,"uses-permission",{a("name"):"android.permission.POST_NOTIFICATIONS"})
for key,val in (("firebase_messaging_auto_init_enabled","false"),("firebase_analytics_collection_enabled","false"),("sampa_push_compile_only","true" if compile_only else "false"),("sampa_push_owner_test","true" if owner_test else "false")):
 ET.SubElement(application,"meta-data",{a("name"):key,a("value"):val})
service=ET.SubElement(application,"service",{a("name"):".SampaMessagingService",a("exported"):"false"})
intent=ET.SubElement(service,"intent-filter");ET.SubElement(intent,"action",{a("name"):"com.google.firebase.MESSAGING_EVENT"})
tree.write(manifest,encoding="unicode")
print("Prepared compile-only Android push shell. No network request made." if compile_only else "Prepared private owner-test Android push shell. No network request made." if owner_test else "Prepared opt-in Android push shell. No network request made.")
