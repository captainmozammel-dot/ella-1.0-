import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ella.assistant',
  appName: 'Ella',
  webDir: 'dist',
  android: {
    minWebViewVersion: 90,
  },
};

export default config;
