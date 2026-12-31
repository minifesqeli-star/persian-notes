plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "ir.sampastudy.study"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "ir.sampastudy.study"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        // Direct downloadable build for ARM64 only; exclude JNI-only ABI leftovers.
        ndk { abiFilters.add("arm64-v8a") }
    }

    packaging {
        jniLibs {
            // Compress native libraries for the direct-download APK. Android extracts
            // them at install time; the installed footprint is larger than the APK.
            useLegacyPackaging = true
            excludes += setOf("**/armeabi-v7a/**", "**/x86_64/**", "**/x86/**")
        }
    }

    val keyPath = System.getenv("STUDY_SIGNING_STORE")
    val passPath = System.getenv("STUDY_SIGNING_PASS_FILE")
    val hasReleaseKey = !keyPath.isNullOrBlank() && !passPath.isNullOrBlank()
    if (hasReleaseKey) {
        signingConfigs.create("stableRelease") {
            storeFile = file(keyPath!!)
            storePassword = file(passPath!!).readText().trim()
            keyAlias = "sampa-study-release"
            keyPassword = storePassword
        }
    }

    buildTypes {
        release {
            // Never sign a release with a debug key. Supply the protected existing signing key.
            signingConfig = if (hasReleaseKey) signingConfigs.getByName("stableRelease") else null
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
