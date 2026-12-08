const fs=require('node:fs');
module.exports = ({ config }) => ({
  ...config,
  extra: {...config.extra, nativeMapsEnabled: !!process.env.GOOGLE_MAPS_ANDROID_KEY?.trim()},
  plugins: [...(config.plugins||[]), ...(process.env.GOOGLE_MAPS_ANDROID_KEY?.trim() ? [['react-native-maps',{androidGoogleMapsApiKey:process.env.GOOGLE_MAPS_ANDROID_KEY.trim()}]] : [])],
  android: {
    ...config.android,
    versionCode: Number(process.env.KONSTA_VERSION_CODE || config.android.versionCode || 1),
    ...(fs.existsSync('./google-services.json')?{googleServicesFile:'./google-services.json'}:{}),
  },
});
