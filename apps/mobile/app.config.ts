import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Placeholder',
  slug: 'placeholder',
  scheme: 'placeholder',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  platforms: ['android', 'ios', 'web'],
  ios: {
    bundleIdentifier: 'com.example.placeholder',
    supportsTablet: true,
  },
  android: {
    package: 'com.example.placeholder',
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
  },
};

export default config;