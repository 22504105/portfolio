/**
 * Release signing for local builds (D-046). `expo prebuild` regenerates android/app/build.gradle,
 * which signs release builds with the public debug key; this plugin adds a `release` signing config
 * that reads the keystore from user Gradle properties (never from the repository):
 *
 *   ETOILE_STORE_FILE, ETOILE_STORE_PASSWORD, ETOILE_KEY_ALIAS, ETOILE_KEY_PASSWORD
 *
 * (in %GRADLE_USER_HOME%\gradle.properties, see docs/deployment.md §3). Without them the release
 * build falls back to the debug key with a loud warning — EAS builds replace signing with the
 * keystore stored in EAS anyway.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// etoile-release-signing';

function addSigning(gradle) {
  if (gradle.includes(MARK)) return gradle;
  const debugBlock = /(signingConfigs\s*\{\s*debug\s*\{[^}]*\})/;
  if (!debugBlock.test(gradle))
    throw new Error('withReleaseSigning: signingConfigs.debug not found');
  let out = gradle.replace(
    debugBlock,
    `$1
        ${MARK}
        release {
            if (findProperty('ETOILE_STORE_FILE')) {
                storeFile file(findProperty('ETOILE_STORE_FILE'))
                storePassword findProperty('ETOILE_STORE_PASSWORD')
                keyAlias findProperty('ETOILE_KEY_ALIAS')
                keyPassword findProperty('ETOILE_KEY_PASSWORD')
            }
        }`,
  );
  const releaseUse = /(release\s*\{[^{}]*?)signingConfig signingConfigs\.debug/;
  if (!releaseUse.test(out)) throw new Error('withReleaseSigning: release signingConfig not found');
  out = out.replace(
    releaseUse,
    `$1signingConfig findProperty('ETOILE_STORE_FILE') ? signingConfigs.release : signingConfigs.debug
            if (!findProperty('ETOILE_STORE_FILE')) {
                logger.warn('ÉTOILE: ETOILE_STORE_FILE is not set — this release APK is signed with the DEBUG key and cannot update an installed ÉTOILE.')
            }`,
  );
  return out;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    c.modResults.contents = addSigning(c.modResults.contents);
    return c;
  });
};
module.exports.addSigning = addSigning;
