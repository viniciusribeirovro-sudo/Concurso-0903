import type { ExpoConfig } from 'expo/config';

const NAVY = '#0B1F4B';

// O GitHub Actions define APP_VERSION_CODE (sempre crescente) para permitir atualizar o app.
const versionCode = Number(process.env.APP_VERSION_CODE) || 1;

const config: ExpoConfig = {
  name: 'APROVA+',
  slug: 'aprova-mais',
  version: '1.0.0',
  scheme: 'aprovamais',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  android: {
    package: 'br.com.aprovamais.app',
    versionCode,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      monochromeImage: './assets/monochrome-icon.png',
      backgroundColor: NAVY,
    },
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: NAVY,
        dark: { image: './assets/splash-icon.png', backgroundColor: '#061129' },
      },
    ],
  ],
};

export default config;
