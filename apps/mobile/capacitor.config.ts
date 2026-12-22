import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  android: {useLegacyBridge:true},
  appId: 'com.smartschool.parentteacher',
  appName: 'Smart School',
  webDir: 'dist/mobile/browser',
};

export default config;
