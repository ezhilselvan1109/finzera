const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Production Expo config plugin for Android SQLCipher OpenSSL packaging.
 *
 * `expo-sqlite@55.0.20` declares `compileOnly 'io.github.ronickg:openssl:3.3.2-1'`
 * (a Prefab-only AAR lacking standard `jni/` folders), so `libcrypto.so` is omitted
 * unless extracted from Prefab into `jniLibs`.
 *
 * Survives `npx expo prebuild --platform android --clean` and packages `libcrypto.so`
 * cleanly into both Debug and Release builds (`arm64-v8a` and other configured ABIs)
 * without duplicate `.so` conflicts.
 */
const OPENSSL_MARKER_START = '// @finzera/sqlcipher-openssl-start';
const OPENSSL_MARKER_END = '// @finzera/sqlcipher-openssl-end';

const GRADLE_SNIPPET = `${OPENSSL_MARKER_START}
configurations {
    finzeraOpensslPackage {
        transitive = false
    }
}

dependencies {
    if ((findProperty('expo.sqlite.useSQLCipher') ?: "") == "true") {
        implementation("io.github.ronickg:openssl:3.3.2-1")
        finzeraOpensslPackage("io.github.ronickg:openssl:3.3.2-1")
    }
}

if ((findProperty('expo.sqlite.useSQLCipher') ?: "") == "true") {
    def finzeraOpenSslJniDir = layout.buildDirectory.dir("generated/finzeraOpensslJniLibs")
    tasks.register("copyFinzeraOpenSslJniLibs", Sync) {
        from({ configurations.finzeraOpensslPackage.collect { zipTree(it) } }) {
            include "prefab/modules/crypto/libs/android.*/libcrypto.so"
            eachFile { f ->
                def abi = f.relativePath.segments[4].replaceFirst("android.", "")
                f.path = "\$abi/libcrypto.so"
            }
            includeEmptyDirs = false
        }
        into finzeraOpenSslJniDir
    }
    tasks.named("preBuild").configure { dependsOn("copyFinzeraOpenSslJniLibs") }
    android.sourceSets.main.jniLibs.srcDir(finzeraOpenSslJniDir)
}
${OPENSSL_MARKER_END}`;

function withSqlCipherOpenSsl(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error(`Expected Groovy build.gradle, received ${mod.modResults.language}`);
    }
    const contents = mod.modResults.contents;
    if (contents.includes(OPENSSL_MARKER_START)) {
      return mod;
    }
    mod.modResults.contents = `${contents.trimEnd()}\n\n${GRADLE_SNIPPET}\n`;
    return mod;
  });
}

module.exports = withSqlCipherOpenSsl;
