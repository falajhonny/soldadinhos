import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.soldadinhos.quintal',
  appName: 'Plastic Soldiers',
  webDir: 'dist',
  android: { backgroundColor: '#2a2462' },
  plugins: { SplashScreen: { backgroundColor: '#2a2462', launchAutoHide: true } },
};

export default config;
