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
  },
  web: {
    bundler: 'metro',
    output: 'single',
  },
};

export default config;