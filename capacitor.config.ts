import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.deutschcoach.app',
  appName: 'Deutsch Coach',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#f6f5f0',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
