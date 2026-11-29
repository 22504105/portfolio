// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addSigning } = require('../../plugins/withReleaseSigning');

const GRADLE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled false
        }
    }
}`;

describe('withReleaseSigning', () => {
  it('adds a release signing config from Gradle properties and uses it for release only', () => {
    const out: string = addSigning(GRADLE);
    expect(out).toContain("storeFile file(findProperty('ETOILE_STORE_FILE'))");
    expect(out).toContain(
      "signingConfig findProperty('ETOILE_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );
    // debug build type keeps the debug key
    expect(out).toMatch(/debug \{\s*signingConfig signingConfigs\.debug\s*\}/);
    // no secrets in the generated file
    expect(out).not.toMatch(/storePassword '(?!android)/);
  });

  it('is idempotent', () => {
    const once: string = addSigning(GRADLE);
    expect(addSigning(once)).toBe(once);
  });
});
