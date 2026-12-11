import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCacheBustedReloadUrl, detectDevicePlatform } from './platformDetect';

test('detects HarmonyOS before generic Android UA markers', () => {
  const result = detectDevicePlatform(
    'Mozilla/5.0 (Linux; Android 12; HarmonyOS; NOH-NX9) AppleWebKit/537.36'
  );
  assert.equal(result.id, 'harmony');
  assert.equal(result.badgeName, 'HarmonyOS');
  assert.equal(result.supportsApk, true);
});

test('detects Android and enables APK download option', () => {
  const result = detectDevicePlatform(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'
  );
  assert.equal(result.id, 'android');
  assert.equal(result.badgeName, 'Android');
  assert.equal(result.headingAr, 'أندرويد (Android)');
  assert.equal(result.supportsApk, true);
});

test('detects iOS including iPadOS touch macintosh UA', () => {
  const iphone = detectDevicePlatform(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'
  );
  assert.equal(iphone.id, 'ios');
  assert.equal(iphone.supportsApk, false);

  const ipad = detectDevicePlatform(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    { maxTouchPoints: 5 }
  );
  assert.equal(ipad.id, 'ios');
});

test('detects Windows, macOS, and Linux desktops', () => {
  assert.equal(
    detectDevicePlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)').id,
    'windows'
  );
  assert.equal(
    detectDevicePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)').id,
    'macos'
  );
  assert.equal(
    detectDevicePlatform('Mozilla/5.0 (X11; Linux x86_64)').id,
    'linux'
  );
});

test('buildCacheBustedReloadUrl appends or updates v query param cleanly', () => {
  assert.equal(
    buildCacheBustedReloadUrl('https://dirham.app/settings?tab=apps', 1700000000),
    'https://dirham.app/settings?tab=apps&v=1700000000'
  );
  assert.equal(
    buildCacheBustedReloadUrl('https://dirham.app/?v=123', 456),
    'https://dirham.app/?v=456'
  );
});
