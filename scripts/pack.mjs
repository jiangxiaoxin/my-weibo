import { nextVersion, publish } from './release.mjs'
import builder from 'electron-builder'
import { getNsisPluginsPath } from 'app-builder-lib/out/toolsets/windows.js'
import {
  mkdir,
  mkdtemp,
  writeFile,
  readFile,
  readdir,
  rm,
  rename,
  realpath,
} from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { icon } from './icon.mjs'
import metadata from '../package.json' with { type: 'json' }

const { build, Platform, Arch } = builder
const [mode, suffix, testVersion] = process.argv.slice(2)
const test = mode === '--fixture'
const nsisVersion = '1.2.1'
const unpacked = mode === '--dir'
if (process.platform !== 'win32' || process.arch !== 'x64')
  throw Error('请使用 Windows 64 位环境构建')
if (test && (!/^[0-9a-f]{12}$/.test(suffix) || !['1.0.0', '1.1.0'].includes(testVersion)))
  throw Error('无效的测试参数')
const name = test ? 'weibo98-check-' + suffix : metadata.name
const exe = test ? name : 'Weibo98'
const title = test ? name : '微博 98'
const version = test ? testVersion : unpacked ? metadata.version : nextVersion(metadata.version)
const artifactName = exe + '-Setup-' + version + '.exe'
const release = resolve(test ? 'test-results/install-' + suffix : 'release')
await mkdir(release, { recursive: true })
const root = await realpath(release)
if (dirname(root) !== (await realpath(test ? 'test-results' : '.')))
  throw Error('输出目录不在项目内')
const stage = await mkdtemp(join(root, '.pack-'))
const include = join(stage, 'installer.nsh')
const artwork = join(stage, 'app.ico')

// Compile the uninstaller's inventory from the staged application, never from a user-writable file at uninstall time.
async function prepare({ appOutDir }) {
  await rm(join(appOutDir, 'resources', 'default_app.asar'), { force: true })
  if (unpacked) return
  if (test && version === '1.0.0')
    await writeFile(join(appOutDir, 'resources', 'retired.dat'), 'previous release')
  const files = [],
    dirs = []
  async function visit(folder) {
    for (const f of await readdir(join(appOutDir, folder), { withFileTypes: true })) {
      if (!/^[a-zA-Z0-9_+ .-]+$/.test(f.name) || f.isSymbolicLink())
        throw Error('意外的打包路径 ' + f.name)
      const path = join(folder, f.name)
      if (f.isDirectory()) {
        await visit(path)
        dirs.push('  RMDir "$INSTDIR\\' + path + '"')
      } else {
        files.push('  Delete "$INSTDIR\\' + path + '"')
      }
    }
  }
  await visit('')
  const source = await readFile('scripts/installer.nsh', 'utf8')
  await writeFile(
    include,
    [
      '\uFEFF!if "${APP_PACKAGE_NAME}" != "' + name + '"',
      '  !error "Mismatched app data name"',
      '!endif',
      '!macro removeOwnedFiles',
      '  ClearErrors',
      ...files,
      '  IfErrors 0 +4',
      '  MessageBox MB_OK|MB_ICONEXCLAMATION "程序文件被占用，请关闭应用后重试。" /SD IDOK',
      '  SetErrorLevel 2',
      '  Quit',
      ...dirs,
      '  ClearErrors',
      '!macroend',
      test ? '!define WEIBO_TEST_BUILD' : '',
      source,
    ].join('\r\n'),
  )
}

try {
  if (!test) {
    const vite = await import('vite')
    await vite.build({ define: { __APP_VERSION__: JSON.stringify(version) } })
  }
  await writeFile(artwork, icon())
  // Use npm's configured mirror in environments where GitHub release downloads are not reachable.
  if (process.env.npm_config_registry?.includes('registry.npmmirror.com')) {
    process.env.ELECTRON_BUILDER_BINARIES_MIRROR ??=
      'https://npmmirror.com/mirrors/electron-builder-binaries/'
  }
  // Use the native compiler from the verified bundle. The .cmd wrapper loses quoting on Windows.
  if (!unpacked && !process.env.ELECTRON_BUILDER_NSIS_DIR) {
    process.env.ELECTRON_BUILDER_NSIS_DIR = dirname(await getNsisPluginsPath(nsisVersion))
  }
  // electron-builder normalizes the files array in place. A retry needs a fresh config.
  const createOptions = () => ({
    targets: Platform.WINDOWS.createTarget(unpacked ? 'dir' : 'nsis', Arch.x64),
    publish: 'never',
    config: {
      appId: test ? 'local.weibo98.check.' + suffix : 'local.weibo98.reader',
      productName: title,
      compression: test ? 'store' : 'normal',
      executableName: exe,
      extraMetadata: { name, version, productName: exe },
      directories: { output: unpacked ? root : stage, buildResources: stage },
      electronDist: resolve('node_modules/electron/dist'),
      toolsets: { nsis: nsisVersion, winCodeSign: '1.1.0' },
      files: ['dist/**/*', 'electron/**/*', 'scripts/icon.mjs', 'CREDITS.md', 'package.json'],
      asar: true,
      npmRebuild: false,
      electronLanguages: ['zh-CN', 'en-US'],
      win: { icon: artwork, target: 'nsis' },
      nsis: {
        guid: test ? '87ba2978-0926-4296-8659-' + suffix : undefined,
        artifactName,
        oneClick: false,
        perMachine: false,
        allowElevation: false,
        allowToChangeInstallationDirectory: true,
        installerLanguages: ['zh_CN'],
        shortcutName: title,
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
        uninstallDisplayName: title,
        differentialPackage: false,
        packElevateHelper: false,
        include,
      },
      afterPack: prepare,
    },
  })
  try {
    await build(createOptions())
  } catch (error) {
    // The compiler reopens its own staged output after producing the uninstaller.
    if (unpacked || !/makensis\.exe[\s\S]*Can't open output file/i.test(error.message)) throw error
    console.warn('临时安装包暂时无法写入，稍后重试一次。')
    await pause(2500)
    await build(createOptions())
  }
  if (unpacked) console.log('免安装目录', join(root, 'win-unpacked'))
  else {
    if (test) await rename(join(stage, artifactName), join(root, artifactName))
    else await publish(stage, root, version)
    console.log('安装包', join(root, artifactName))
  }
} finally {
  if (dirname(await realpath(stage)) === root && /^\.pack-[a-zA-Z0-9]+$/.test(basename(stage))) {
    await rm(stage, { recursive: true, force: true, maxRetries: 4 })
  }
}
