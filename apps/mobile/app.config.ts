import type { ExpoConfig } from 'expo/config';
import {withAndroidManifest,type ConfigPlugin} from '@expo/config-plugins';

// An internal APK uses a separate identity, so installing it cannot replace
// another build or take over its session/storage.
const offlineAgenda = process.env.LIFEQUEST_BUILD_VARIANT === 'agenda-qa' &&
  process.env.EXPO_PUBLIC_LIFEQUEST_AGENDA_QA === '1' &&
  process.env.EXPO_PUBLIC_LIFEQUEST_TEST_MODE === '1' &&
  process.env.EXPO_PUBLIC_SUPABASE_URL === 'https://lifequest-demo.invalid';
const internalPreview = process.env.LIFEQUEST_BUILD_VARIANT === 'internal-preview';
// This foreground-service type needs its own Android/Play review. It is
// deliberately present only in the isolated native QA variant.
const selectedUsageQaService:ConfigPlugin=config=>withAndroidManifest(config,result=>{
  const application=result.modResults.manifest.application?.[0];
  if(!application)throw Error('Android application manifest missing');
  const serviceName='expo.modules.selectedusage.SelectedUsageLiveService';
  application.service=application.service??[];
  application.service=application.service.filter(s=>s.$['android:name']!==serviceName);
  application.service.push({
    $:{'android:name':serviceName,'android:exported':'false','android:foregroundServiceType':'specialUse'},
    property:[{$:{'android:name':'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
      'android:value':'Explicit user-started digital wellbeing session, selected-app activity break reminders with visible stop control, no other app monitoring'}}],
  } as NonNullable<typeof application.service>[number]);
  return result;
});

const config: ExpoConfig = {
  name: offlineAgenda ? 'LifeQuest Agenda QA' : internalPreview ? 'LifeQuest Preview' : 'Placeholder',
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
    package: offlineAgenda ? 'com.aaminahhkhan.lifequest.agendaqa' : internalPreview ? 'com.aaminahhkhan.lifequest.preview' : 'com.example.placeholder',
    permissions: [
      'RECEIVE_BOOT_COMPLETED',
      'SCHEDULE_EXACT_ALARM',
      'POST_NOTIFICATIONS',
      ...(offlineAgenda ? ['PACKAGE_USAGE_STATS','FOREGROUND_SERVICE','FOREGROUND_SERVICE_SPECIAL_USE'] : [])
    ]
  },
  plugins: [
    ['expo-image-picker', {photosPermission:'Choose a private photo for a LifeQuest achievement.',cameraPermission:'Take a private photo for a LifeQuest achievement.',microphonePermission:false}],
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

export default offlineAgenda?selectedUsageQaService(config):config;