"""Prepare disposable owner-test Android shell. Requires approved client config.
Never writes release keys or passwords to source; signing uses protected files.
"""
from pathlib import Path
import hashlib, os, shutil, subprocess, sys
if len(sys.argv)!=3: raise SystemExit('usage: prepare-v100-android.py GENERATED_SHELL APPROVED_CLIENT_CONFIG_JSON')
project=Path(sys.argv[1]).resolve(); config=Path(sys.argv[2]).resolve()
assert 'version: 1.0.0+15' in (project/'pubspec.yaml').read_text()
p=project/'android/app/src/main/AndroidManifest.xml';s=p.read_text();assert 'android:label="sampa_consulting_native"' in s
s=s.replace('<application','<uses-permission android:name="android.permission.INTERNET" />\n    <application android:usesCleartextTraffic="false" android:allowBackup="false"',1).replace('android:label="sampa_consulting_native"','android:label="سمپا مشاوره"');p.write_text(s)
expected={'android-legacy-192.png':'dd70fc2a4a0e105412b87a2de5042258c8630ee72b0d01f4228e864ce42af155','android-foreground-512.png':'166d19e6a3fd920ea0db13d94fdb4445899e444bcd5a172a476c01ad5d128385'}
for f,h in expected.items():assert hashlib.sha256((project/'assets/launcher'/f).read_bytes()).hexdigest()==h,f
app=p.parent
for f in app.glob('res/mipmap-*/ic_launcher.png'):f.unlink()
legacy=app/'res/mipmap-xxxhdpi/ic_launcher.png';legacy.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(project/'assets/launcher/android-legacy-192.png',legacy)
fg=app/'res/drawable-nodpi/sampa_launcher_foreground.png';fg.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(project/'assets/launcher/android-foreground-512.png',fg)
adaptive=app/'res/mipmap-anydpi-v26/ic_launcher.xml';adaptive.parent.mkdir(parents=True,exist_ok=True);(app/'res/values/sampa_launcher_colors.xml').write_text('<resources><color name="sampa_launcher_background">#281137</color></resources>');adaptive.write_text('<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/sampa_launcher_background"/><foreground android:drawable="@drawable/sampa_launcher_foreground"/></adaptive-icon>')
subprocess.run([sys.executable,str(Path(__file__).with_name('install-android-push.py')),str(project),str(config),'--owner-test'],check=True,env={**os.environ,'SAMPA_NATIVE_PUSH_OWNER_TEST':'true','SAMPA_NATIVE_PUSH_COMPILE_ONLY':'false','SAMPA_NATIVE_PUSH_RELEASE_APPROVED':'false'})
p=project/'android/app/build.gradle.kts';s=p.read_text();assert 'signingConfig = signingConfigs.getByName("debug")' in s
s=s.replace('    buildTypes {','''    signingConfigs {
        create("sampaRelease") {
            storeFile = file(System.getenv("CONSULTING_SIGNING_STORE") ?: "/missing-sampa-signing-keystore")
            val passFile = System.getenv("CONSULTING_SIGNING_PASS_FILE")
            storePassword = passFile?.let { file(it).readText().trim() } ?: ""
            keyPassword = storePassword
            keyAlias = "sampa-release"
            storeType = "PKCS12"
        }
    }
    packaging { jniLibs.useLegacyPackaging = true }
    buildTypes {''',1).replace('signingConfig = signingConfigs.getByName("debug")','signingConfig = signingConfigs.getByName("sampaRelease")');p.write_text(s)
