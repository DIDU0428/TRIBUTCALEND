import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tributcalend.app',
  appName: 'TRIBUTCALEND',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;