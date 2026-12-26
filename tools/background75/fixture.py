"""Build ONLY a disposable receipt-check fixture. No ANDND code graph, release identity or endpoints."""
from pathlib import Path
from xml.etree import ElementTree as Xml
from hashlib import sha256
from zipfile import ZipFile
from tempfile import TemporaryDirectory
import os
import subprocess
import secrets
import json
import shutil
import argparse

ROOT = Path(__file__).resolve().parents[2]
MODULE = ROOT / 'android/background75'
TEST = ROOT / 'tests/background75'
OUT = ROOT / 'private/background75-run-r2'
PINS = {
    'javascriptengine.aar': 'cd941752c295975f1d405e07b3ca935d4c3b1b7e63c8f1cea1e64375facf31a9',
    'guava.jar': '12429ff9ac33b7afd8b1a5071179757cf4d3c47f0f4099bc0384e644ecbf82dd',
    'core-1.13.1.aar': '2c27de199535675005553066597a4b20fa1eea7c228ab4ef6b32b5fe39ca1f59',
    'concurrent-futures-1.1.0.jar': '0ce067c514a0d1049d1bebdf709e344ed3266fe9744275682937cdcb13334e9e',
    'failureaccess-1.0.1.jar': 'a171ee4c734dd2da837e4b16be9df4661afab72a41adaf31eb84dfdaf936ca26',
    'annotation-jvm-1.8.1.jar': '9aab326d9492800991854360ac248f493ce7f7c3183519309b78ace9e240f6f6',
    'kotlin-stdlib-2.0.21.jar': 'f31cc53f105a7e48c093683bbd5437561d1233920513774b470805641bedbc09'
}
def library_files(cache, dest):
    for name, fingerprint in PINS.items():
        source = ROOT / 'private/background75-r1/libs' / name
        if not source.is_file():
            source = next(cache.glob('*/*/*/*/' + name), None)
        if not source or sha256(source.read_bytes()).hexdigest() != fingerprint:
            raise ValueError('Missing or changed library ' + name)
        target = dest / source.with_suffix('.jar').name
        if name.endswith('.aar'):
            with ZipFile(source) as aar:
                target.write_bytes(aar.read('classes.jar'))
        else:
            shutil.copyfile(source, target)
        yield target

def sources():
    return [MODULE / 'src' / (f + '.java') for f in
            ('CheckInput','CheckQueue','CheckStore','ReceiptSandbox','CheckService',
             'LocalChecks','CheckWork','CheckScreen')] + [
                TEST / 'src/TraceApp.java', TEST / 'src/Probe.java', TEST / 'src/Boundaries.java']

def studio_build(temp, libs, manifest, env):
    # Separate scratch Gradle project. Never include the game or run its asset tasks.
    gradle = Path(env['GRADLE_USER_HOME']) / 'wrapper/dists/gradle-8.14.8-bin'
    executable, = gradle.glob('*/gradle-8.14.8/bin/gradle')
    (temp/'settings.gradle').write_text("""
pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = 'bg75'
""")
    (temp/'build.gradle').write_text("""
plugins { id 'com.android.application' version '8.9.2' }
android {
    namespace 'io.joey.bgcheck'
    compileSdk 35
    buildToolsVersion '35.0.0'
    defaultConfig {
        applicationId 'io.joey.bgcheck'
        minSdk 26
        targetSdk 35
    }
    compileOptions {
        sourceCompatibility JavaVersion.VERSION_11
        targetCompatibility JavaVersion.VERSION_11
    }
    sourceSets.main {
        manifest.srcFile 'AndroidManifest.xml'
        java.srcDirs = ['src']
        assets.srcDirs = ['assets']
    }
}
dependencies { implementation fileTree(dir:'libs', include:['*.jar']) }
""")
    (temp/'gradle.properties').write_text('android.useAndroidX=true\nandroid.builder.sdkDownload=false\n')
    (temp/'src').mkdir()
    (temp/'libs').mkdir()
    for p in sources():
        shutil.copyfile(p,temp/'src'/p.name)
    for lib in libs:
        shutil.move(lib,temp/'libs'/lib.name)
    manifest.getroot().attrib.pop('package')
    manifest.write(temp/'AndroidManifest.xml',encoding='utf-8',xml_declaration=True)
    android = temp / 'android-only'
    android.mkdir()
    isolated = dict(env, ANDROID_SDK_ROOT=env['ANDROID_HOME'], ANDROID_USER_HOME=str(android),
                    HOME=str(temp), ANDROID_EMULATOR_HOME=str(android))
    subprocess.run([executable,'--offline','--no-daemon','--max-workers=2','--console=plain',
                    '-Duser.home='+str(temp),'assembleDebug'],cwd=temp,env=isolated,check=True)
    path, = (temp/'build/outputs/apk/debug').glob('*.apk')
    with ZipFile(path) as apk:
        if apk.read('assets/receipt-slice.js') != (MODULE/'assets/receipt-slice.js').read_bytes():
            raise ValueError('Missing verifier in isolated Studio build')
    save_build(path,OUT/'studio'/'probe.apk')

def save_build(path, target):
    target.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(path,target)
    proof = dict(files={str(p.relative_to(ROOT)):sha256(p.read_bytes()).hexdigest()
        for p in [*sources(),MODULE/'assets/receipt-slice.js',TEST/'AndroidManifest.xml',MODULE/'AndroidManifest.xml',Path(__file__).resolve()]},
        libraries=PINS, size=target.stat().st_size, apk=sha256(target.read_bytes()).hexdigest())
    (target.parent/'build.json').write_text(json.dumps(proof,indent=2)+'\n')
    print('Disposable debug APK',proof['size'],proof['apk'])

def build(temp, studio):
    sdk = Path(os.environ['ANDROID_HOME'])
    tools = sdk / 'build-tools/35.0.0'
    jdk = Path(os.environ['JAVA_HOME']) / 'bin'
    platform = sdk / 'platforms/android-35/android.jar'
    cache = Path(os.environ['GRADLE_USER_HOME']) / 'caches/modules-2/files-2.1'
    env = dict(os.environ, BG75_PASSWORD=secrets.token_hex(20))
    def run(*cmd):
        subprocess.run(cmd, cwd=temp, env=env, check=True)
    libs = list(library_files(cache, temp))
    manifest = Xml.parse(TEST / 'AndroidManifest.xml')
    service = Xml.parse(MODULE / 'AndroidManifest.xml').find('application/service')
    manifest.find('application').append(service)
    if manifest.getroot().get('package') != 'io.joey.bgcheck' or manifest.findall('uses-permission'):
        raise ValueError('Unexpected fixture identity or permissions')
    Xml.register_namespace('android','http://schemas.android.com/apk/res/android')
    manifest.write(temp / 'AndroidManifest.xml', encoding='utf-8', xml_declaration=True)
    asset = MODULE / 'assets/receipt-slice.js'
    if sha256(asset.read_bytes()).hexdigest() not in sources()[0].read_text():
        raise ValueError('Verifier asset pin changed')
    for part in ['dex','classes','assets']:
        (temp / part).mkdir()
    shutil.copyfile(asset,temp / 'assets'/asset.name)
    if studio:
        return studio_build(temp,libs,manifest,env)
    run(tools / 'aapt2','link','-I',platform,'-A','assets','--manifest','AndroidManifest.xml','-o','probe.apk')
    run(jdk / 'javac','--release','11','-encoding','UTF-8','-classpath',os.pathsep.join(map(str,[platform,*libs])),
        '-d','classes',*sources())
    run(jdk / 'jar','cf','code.jar','-C','classes','.')
    run(tools/'d8','--min-api','26','--lib',platform,'--output','dex','code.jar',*libs)
    with ZipFile(temp/'probe.apk','a') as apk:
        for dex in sorted((temp/'dex').glob('classes*.dex')):
            apk.write(dex,dex.name)
    run(tools/'zipalign','-f','4','probe.apk','aligned.apk')
    run(jdk/'keytool','-genkeypair','-keystore','test.p12','-alias','test','-keyalg','RSA','-validity','3',
        '-storepass:env','BG75_PASSWORD','-dname','CN=Disposable Background Probe')
    run(tools/'apksigner','sign','--ks','test.p12','--ks-pass','env:BG75_PASSWORD','--out','test.apk','aligned.apk')
    save_build(temp/'test.apk',OUT/'build'/'probe.apk')

if __name__ == '__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument('--studio',action='store_true')
    args=parser.parse_args()
    with TemporaryDirectory(prefix='bg75-') as folder:
        build(Path(folder), args.studio)
