// Expo modules ship as prebuilt artifacts inside node_modules
// (*/local-maven-repo). Gradle still asks Maven Central for them first, and
// when Maven Central rate-limits the build machine (HTTP 429) Gradle treats
// that as a hard error instead of moving on, so the whole build fails.
// Telling the remote repositories not to serve Expo's groups sends Gradle
// straight to the local copies.
const { withProjectBuildGradle } = require("expo/config-plugins");

const MARKER = "// with-local-expo-modules";

const BLOCK = `
${MARKER}
allprojects {
  repositories.configureEach { repo ->
    if (repo instanceof MavenArtifactRepository) {
      def url = repo.url.toString()
      if (url.contains("repo.maven.apache.org") || url.contains("jitpack.io")) {
        repo.content {
          excludeGroupByRegex "expo\\\\.modules(\\\\..*)?"
          excludeGroupByRegex "host\\\\.exp\\\\.exponent(\\\\..*)?"
        }
      }
    }
  }
}
`;

module.exports = function withLocalExpoModules(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += BLOCK;
    }
    return cfg;
  });
};
