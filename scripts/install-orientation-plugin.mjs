#!/usr/bin/env node
/* v3.9: install the in-project ScreenOrientation Capacitor plugin
   into a generated Android project and stamp the app version.
   The source zip deliberately does not carry the generated
   android/ tree (CI runs `npx cap add android`), so this script
   recreates the two native pieces after cap add/sync:
     1. ScreenOrientationPlugin.java (setRequestedOrientation)
     2. MainActivity registering it before super.onCreate
   It also patches versionCode/versionName in app/build.gradle
   from package.json (version + versionCode) so a CI-built APK
   matches the locally built one. Idempotent: safe to re-run.
   Usage: node scripts/install-orientation-plugin.mjs */
import {
  readFileSync, writeFileSync, existsSync, mkdirSync
} from 'node:fs';
import { dirname } from 'node:path';

const PLUGIN_PATH =
  'android/app/src/main/java/au/ken/evcharge/ScreenOrientationPlugin.java';
const MAIN_PATH =
  'android/app/src/main/java/au/ken/evcharge/MainActivity.java';
const GRADLE_PATH = 'android/app/build.gradle';

if (!existsSync('android/app/src/main/java')) {
  console.error('android/ not found — run "npx cap add android" first.');
  process.exit(1);
}

const PLUGIN_JAVA = `package au.ken.evcharge;

import android.content.pm.ActivityInfo;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * v3.9 screen rotation setting (Portrait / Landscape / Auto).
 * Minimal in-project plugin so no extra dependency is needed:
 * JS calls ScreenOrientation.setOrientation({mode}) and the
 * activity's requested orientation is set accordingly. Auto
 * restores the system default (SCREEN_ORIENTATION_UNSPECIFIED),
 * which is the pre-v3.9 behaviour.
 */
@CapacitorPlugin(name = "ScreenOrientation")
public class ScreenOrientationPlugin extends Plugin {

    @PluginMethod
    public void setOrientation(PluginCall call) {
        String mode = call.getString("mode", "auto");
        final int orientation;
        if ("portrait".equals(mode)) {
            orientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        } else if ("landscape".equals(mode)) {
            orientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE;
        } else {
            orientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        }
        if (getActivity() == null) {
            call.reject("No activity");
            return;
        }
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(orientation);
            call.resolve();
        });
    }
}
`;

mkdirSync(dirname(PLUGIN_PATH), { recursive: true });
if (existsSync(PLUGIN_PATH) &&
    readFileSync(PLUGIN_PATH, 'utf8') === PLUGIN_JAVA) {
  console.log('already present: ' + PLUGIN_PATH);
} else {
  writeFileSync(PLUGIN_PATH, PLUGIN_JAVA);
  console.log('wrote: ' + PLUGIN_PATH);
}

const MAIN_JAVA = `package au.ken.evcharge;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // v3.9: screen rotation setting (Portrait/Landscape/Auto).
        registerPlugin(ScreenOrientationPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;

if (existsSync(MAIN_PATH) &&
    readFileSync(MAIN_PATH, 'utf8') === MAIN_JAVA) {
  console.log('already present: ' + MAIN_PATH);
} else {
  writeFileSync(MAIN_PATH, MAIN_JAVA);
  console.log('wrote: ' + MAIN_PATH);
}

// Stamp versionCode/versionName from package.json.
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
if (existsSync(GRADLE_PATH) && pkg.version && pkg.versionCode) {
  let gradle = readFileSync(GRADLE_PATH, 'utf8');
  const before = gradle;
  gradle = gradle.replace(/versionCode\s+\d+/,
    'versionCode ' + pkg.versionCode);
  gradle = gradle.replace(/versionName\s+"[^"]*"/,
    'versionName "' + pkg.version + '"');
  if (gradle !== before) {
    writeFileSync(GRADLE_PATH, gradle);
    console.log('stamped ' + GRADLE_PATH + ': versionCode ' +
      pkg.versionCode + ', versionName ' + pkg.version);
  } else {
    console.log('version already stamped in ' + GRADLE_PATH);
  }
}
