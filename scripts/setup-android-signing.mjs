import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Tauri CLI 生成的 Android 工程默认不启用 release 签名。
 * 该脚本在 CI 生成工程后注入 keystore.properties 读取逻辑，
 * 只有文件存在时才启用签名，因此本地 debug 构建不受影响。
 */
const gradlePath = resolve('src-tauri/gen/android/app/build.gradle.kts')
let source = readFileSync(gradlePath, 'utf8')

if (source.includes('lrcrubyKeystoreProperties')) {
  console.log('Android signing configuration already present')
  process.exit(0)
}

if (!source.includes('import java.io.FileInputStream')) {
  source = source.replace(
    /^(import .*\n)/,
    '$1import java.io.FileInputStream\n',
  )
}

const helper = `
val lrcrubyKeystorePropertiesFile = rootProject.file("keystore.properties")
val lrcrubyKeystoreProperties = java.util.Properties()
if (lrcrubyKeystorePropertiesFile.exists()) {
    lrcrubyKeystoreProperties.load(java.io.FileInputStream(lrcrubyKeystorePropertiesFile))
}
val lrcrubySigningReady = lrcrubyKeystorePropertiesFile.exists()

android {
`

const signingConfig = `    signingConfigs {
        if (lrcrubySigningReady) {
            create("release") {
                keyAlias = lrcrubyKeystoreProperties["keyAlias"] as String
                keyPassword = lrcrubyKeystoreProperties["password"] as String
                storeFile = file(lrcrubyKeystoreProperties["storeFile"] as String)
                storePassword = lrcrubyKeystoreProperties["password"] as String
            }
        }
    }
`

source = source.replace(/android \{\n/, helper)
const buildTypesIndex = source.indexOf('    buildTypes {')
if (buildTypesIndex === -1) {
  throw new Error('Unable to find buildTypes block in generated Gradle file')
}
source =
  source.slice(0, buildTypesIndex) +
  signingConfig +
  source.slice(buildTypesIndex)

source = source.replace(
  /(getByName\("release"\) \{\n)/,
  `$1            if (lrcrubySigningReady) {\n                signingConfig = signingConfigs.getByName("release")\n            }\n`,
)

writeFileSync(gradlePath, source)
console.log('Injected optional release signing configuration')
