import type { ExpoConfig } from 'expo/config';

// An internal APK uses a separate identity, so installing it cannot replace
// another build or take over its session/storage.
const internalPreview = process.env.LIFEQUEST_BUILD_VARIANT === 'internal-preview';

const config: ExpoConfig = {
  name: internalPreview ? 'LifeQuest Preview' : 'Placeholder',
  slug: internalPreview ? 'lifequest-preview' : 'placeholder',
  scheme: internalPreview ? 'lifequest-preview' : 'placeholder',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  platforms: ['android', 'ios', 'web'],
  ios: {
    bundleIdentifier: internalPreview ? 'com.aaminahhkhan.lifequest.preview' : 'com.example.placeholder',
    supportsTablet: true,
  },
  android: {
    package: internalPreview ? 'com.aaminahhkhan.lifequest.preview' : 'com.example.placeholder',
    permissions: [
      'RECEIVE_BOOT_COMPLETED',
      'SCHEDULE_EXACT_ALARM',
      'POST_NOTIFICATIONS'
    ]
  },
  plugins: [
    [
      'expo-notifications',
      {
        color: '#ffffff'
      }
    ]
  ],
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/lifequest-favicon.png',
  },
};

export default config;