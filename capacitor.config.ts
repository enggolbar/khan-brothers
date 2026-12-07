import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = process.env.CAPACITOR_SERVER_URL;
if (!serverUrl) {
  throw new Error('Set CAPACITOR_SERVER_URL to the deployed POS URL before syncing or building Android.');
}

const config: CapacitorConfig = {
  appId: 'com.khanbrothers.pos',
  appName: 'KB Shop POS',
  webDir: 'dist',
  // Set CAPACITOR_SERVER_URL to the deployed POS origin when building the
  // Android app. Loading the hosted app keeps POS API requests same-origin.
  server: { url: serverUrl, cleartext: false },
};

export default config;
