const fs=require('node:fs');
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    versionCode: Number(process.env.KONSTA_VERSION_CODE || config.android.versionCode || 1),
    ...(fs.existsSync('./google-services.json')?{googleServicesFile:'./google-services.json'}:{}),
  },
});
