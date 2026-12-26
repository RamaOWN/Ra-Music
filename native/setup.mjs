// Memasang kode native ke folder android/ hasil "cap add android". Aman dijalankan berulang.
import { readFileSync, writeFileSync, mkdirSync, cpSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const native = join(root, 'native');
const app = join(root, 'android', 'app');
const { appId } = JSON.parse(readFileSync(join(root, 'capacitor.config.json'), 'utf8'));

function patch(file, marker, find, replacement) {
  const text = readFileSync(file, 'utf8');
  if (text.includes(marker)) return;
  if (!find.test(text)) throw new Error(`Gagal patch ${file}: pola ${find} tidak ditemukan`);
  writeFileSync(file, text.replace(find, replacement));
}

// 1. Kode Java
const javaDir = join(app, 'src/main/java', ...appId.split('.'));
mkdirSync(javaDir, { recursive: true });
for (const name of ['MainActivity.java', 'MediaControlsPlugin.java', 'MediaPlaybackService.java']) {
  const source = readFileSync(join(native, 'java', name), 'utf8');
  writeFileSync(join(javaDir, name), source.replaceAll('__PACKAGE__', appId));
}

// 2. Resource (tema gelap + ikon notifikasi)
cpSync(join(native, 'res'), join(app, 'src/main/res'), { recursive: true });

// 3. AndroidManifest.xml
const manifest = join(app, 'src/main/AndroidManifest.xml');
patch(manifest, 'usesCleartextTraffic', /<application/,
  '<application\n        android:usesCleartextTraffic="true"');
patch(manifest, 'MediaPlaybackService', /<\/application>/,
  `    <service
            android:name=".MediaPlaybackService"
            android:foregroundServiceType="mediaPlayback"
            android:exported="false" />
    </application>`);
patch(manifest, 'FOREGROUND_SERVICE_MEDIA_PLAYBACK', /<\/manifest>/,
  `    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
</manifest>`);

// 4. Debug keystore tetap, supaya APK baru bisa menimpa APK lama tanpa uninstall
copyFileSync(join(native, 'debug.keystore'), join(app, 'debug.keystore'));
patch(join(app, 'build.gradle'), "storeFile file('debug.keystore')", /(\n\s*buildTypes\s*\{)/,
  `
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }$1`);

console.log('Kode native terpasang untuk', appId);
