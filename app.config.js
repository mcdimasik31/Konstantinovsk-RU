module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    versionCode: Number(process.env.KONSTA_VERSION_CODE || config.android.versionCode || 1),
  },
});
