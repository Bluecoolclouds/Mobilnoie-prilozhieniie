const appConfig = require("./app.json");

module.exports = () => ({
  ...appConfig,
  expo: {
    ...appConfig.expo,
    extra: {
      ...appConfig.expo.extra,
      clerkPublishableKey: process.env.VITE_CLERK_PUBLISHABLE_KEY,
    },
  },
});