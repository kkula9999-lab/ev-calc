#!/usr/bin/env node
/* Idempotently add the notification/location permissions Capacitor's
   LocalNotifications plugin needs to the generated AndroidManifest.xml:
     - POST_NOTIFICATIONS   (Android 13+ runtime notification permission)
     - SCHEDULE_EXACT_ALARM (exact-time reminders; user grants it in
                             Settings > Apps > Special access > Alarms)
     - USE_EXACT_ALARM      (Android 14+ alternative for alarm-clock apps;
                             declared so exact scheduling works either way)
   Safe to run repeatedly: existing permissions are left untouched.
   Usage: node scripts/patch-android-manifest.mjs [path-to-AndroidManifest.xml] */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const manifestPath = process.argv[2] ||
  'android/app/src/main/AndroidManifest.xml';

if (!existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath} — run "npx cap add android" first.`);
  process.exit(1);
}

const PERMISSIONS = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  // v3.7 temperature: coarse location is enough; denied = postcode.
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION'
];

let xml = readFileSync(manifestPath, 'utf8');
let changed = false;

for (const perm of PERMISSIONS) {
  if (xml.includes(`android:name="${perm}"`)) {
    console.log(`already present: ${perm}`);
    continue;
  }
  const tag = `    <uses-permission android:name="${perm}" />\n`;
  // Insert just before <application ...>, the conventional spot.
  const idx = xml.indexOf('<application');
  if (idx === -1) {
    console.error('No <application> tag found; manifest looks malformed.');
    process.exit(1);
  }
  xml = xml.slice(0, idx) + tag + xml.slice(idx);
  changed = true;
  console.log(`added: ${perm}`);
}

if (changed) {
  writeFileSync(manifestPath, xml);
  console.log(`patched ${manifestPath}`);
} else {
  console.log('manifest already up to date, nothing to do');
}
