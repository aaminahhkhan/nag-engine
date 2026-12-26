/// <reference types="node" />
import type { ExpoConfig } from 'expo/config';
import {withAndroidManifest,withDangerousMod,type ConfigPlugin} from '@expo/config-plugins';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

// An internal APK uses a separate identity, so installing it cannot replace
// another build or take over its session/storage.
const offlineAgenda = process.env.LIFEQUEST_BUILD_VARIANT === 'agenda-qa' &&
  process.env.EXPO_PUBLIC_LIFEQUEST_AGENDA_QA === '1' &&
  process.env.EXPO_PUBLIC_LIFEQUEST_TEST_MODE === '1' &&
  process.env.EXPO_PUBLIC_SUPABASE_URL === 'https://lifequest-demo.invalid';
// A separate synthetic signed-in artifact uses only the explicit loopback
// fixture. Never grant a production or ordinary preview cleartext access.
const authQaRequested=process.env.LIFEQUEST_BUILD_VARIANT==='signed-in-qa';
const authQa=authQaRequested &&
  process.env.EXPO_PUBLIC_LIFEQUEST_TEST_MODE==='0' &&
  process.env.EXPO_PUBLIC_SUPABASE_URL==='http://127.0.0.1:18765' &&
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY==='local-signed-in-fixture-only';
if(authQaRequested&&!authQa)throw Error('Signed-in QA requires the isolated loopback fixture configuration.');
const authQaNetwork:ConfigPlugin=config=>{
  config=withAndroidManifest(config,result=>{
    const application=result.modResults.manifest.application?.[0];
    if(!application)throw Error('Android application manifest missing');
    application.$['android:networkSecurityConfig']='@xml/lifequest_auth_qa_network';
    return result;
  });
  return withDangerousMod(config,['android',async result=>{
    const directory=join(result.modRequest.platformProjectRoot,'app','src','main','res','xml');
    mkdirSync(directory,{recursive:true});
    writeFileSync(join(directory,'lifequest_auth_qa_network.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<network-security-config><base-config cleartextTrafficPermitted="false"/><domain-config cleartextTrafficPermitted="true"><domain includeSubdomains="false">127.0.0.1</domain></domain-config></network-security-config>\n');
    return result;
  }]);
};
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
  name: authQa ? 'LifeQuest Signed-In QA' : offlineAgenda ? 'LifeQuest Agenda QA' : internalPreview ? 'LifeQuest Preview' : 'Placeholder',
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
    package: authQa ? 'com.aaminahhkhan.lifequest.authqa' : offlineAgenda ? 'com.aaminahhkhan.lifequest.agendaqa' : internalPreview ? 'com.aaminahhkhan.lifequest.preview' : 'com.example.placeholder',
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

export default authQa?authQaNetwork(config):offlineAgenda?selectedUsageQaService(config):config;