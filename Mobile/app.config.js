// Extends app.json. Firebase's google-services.json (needed for Android push in
// a real build) is picked up only when it exists, so a checkout without it
// still builds and runs in Expo Go.
const fs = require("fs");
const path = require("path");

module.exports = ({ config }) => {
  const googleServices = "./google-services.json";
  const hasGoogleServices = fs.existsSync(path.join(__dirname, googleServices));
  return {
    ...config,
    android: {
      ...config.android,
      ...(hasGoogleServices ? { googleServicesFile: googleServices } : {}),
    },
  };
};
