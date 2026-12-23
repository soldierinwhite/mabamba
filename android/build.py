"""Build the Android app with nothing but the Android SDK and a JDK (no Gradle): python android/build.py
Result: android/out/mabamba.apk. It is signed with android/mabamba.keystore, made on the first run and never committed.
Keep that file: an installed app only accepts updates signed with the same key."""
import os, shutil, subprocess, sys, zipfile
from pathlib import Path
here = Path(__file__).resolve().parent; out = here / 'out'; win = os.name == 'nt'
def fail(m): sys.exit(m)
sdk = Path(os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT') or (Path(os.environ.get('LOCALAPPDATA', '')) / 'Android/Sdk' if win else Path.home() / 'Android/Sdk'))
newest = lambda d: max((p for p in d.glob('*') if p.is_dir()), key=lambda p: [int(x) if x.isdigit() else 0 for x in p.name.replace('-', '.').split('.')], default=None)
tools, platform = newest(sdk / 'build-tools'), newest(sdk / 'platforms')
if not tools or not platform: fail(f'No Android SDK build tools or platform found in {sdk}. Set ANDROID_HOME.')
studio = [Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/Android Studio/jbr', Path('C:/Program Files/Android/Android Studio/jbr')]
jdk = next((p for p in ([Path(os.environ['JAVA_HOME'])] if os.environ.get('JAVA_HOME') else []) + studio if (p / 'bin' / ('javac.exe' if win else 'javac')).exists()), None) or fail('No JDK found. Set JAVA_HOME to version 11 or newer.')
env = {**os.environ, 'JAVA_HOME': str(jdk), 'PATH': str(jdk / 'bin') + os.pathsep + os.environ['PATH']}
def run(*a): subprocess.run([str(x) for x in a], check=True, env=env)
exe = lambda n: tools / (n + ('.exe' if win else '')); java = lambda n: jdk / 'bin' / (n + ('.exe' if win else ''))
jar = platform / 'android.jar'; key = here / 'mabamba.keystore'
shutil.rmtree(out, ignore_errors=True); (out / 'classes').mkdir(parents=True)
run(exe('aapt2'), 'compile', '--dir', here / 'res', '-o', out / 'res.zip')
run(exe('aapt2'), 'link', '-I', jar, '--manifest', here / 'AndroidManifest.xml', '-o', out / 'raw.apk', out / 'res.zip')
run(java('javac'), '-Xlint:-options', '-source', '11', '-target', '11', '-classpath', jar, '-d', out / 'classes', *(here / 'src').rglob('*.java'))
run(java('java'), '-cp', tools / 'lib/d8.jar', 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', jar, '--output', out, *(out / 'classes').rglob('*.class'))
with zipfile.ZipFile(out / 'raw.apk', 'a', zipfile.ZIP_DEFLATED) as z: z.write(out / 'classes.dex', 'classes.dex')
run(exe('zipalign'), '-f', '4', out / 'raw.apk', out / 'aligned.apk')
if not key.exists(): run(java('keytool'), '-genkeypair', '-keystore', key, '-storepass', 'mabamba', '-alias', 'mabamba', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '20000', '-dname', 'CN=Mabamba')
run(java('java'), '-jar', tools / 'lib/apksigner.jar', 'sign', '--ks', key, '--ks-pass', 'pass:mabamba', '--out', out / 'mabamba.apk', out / 'aligned.apk')
run(java('java'), '-jar', tools / 'lib/apksigner.jar', 'verify', out / 'mabamba.apk')
print('built', out / 'mabamba.apk', (out / 'mabamba.apk').stat().st_size // 1024, 'KB')
