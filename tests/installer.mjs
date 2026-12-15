import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { _electron } from 'playwright-core'

assert.equal(process.platform, 'win32')
const suffix = randomBytes(6).toString('hex')
const name = 'weibo98-check-' + suffix
const guid = '87ba2978-0926-4296-8659-' + suffix
const testDir = resolve('test-results')
await mkdir(testDir, { recursive: true })
assert.equal(dirname(await realpath(testDir)), await realpath('.'))
const root = join(testDir, 'install-' + suffix)
const target = join(root, name)
const exe = join(target, name + '.exe')
const uninstall = join(target, 'Uninstall ' + name + '.exe')
const retired = join(target, 'resources', 'retired.dat')
const personal = join(target, 'user-note.txt')
const profile = join(process.env.APPDATA, name)
const group = join(profile, 'folders-123.json')
const partition = join(profile, 'Partitions', 'weibo-account')
const sessionMarker = join(partition, 'test-session')
const copy = join(process.env.LOCALAPPDATA, name + '-updater')
const keys = [
  'HKCU\\Software\\' + guid,
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\' + guid,
]
const options = { windowsHide: true, timeout: 240000 }
const links = execFileSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-Command',
    "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); [Environment]::GetFolderPath('DesktopDirectory'); [Environment]::GetFolderPath('Programs')",
  ],
  { ...options, encoding: 'utf8' },
)
  .trim()
  .split(/\r?\n/)
  .map((dir) => join(dir, name + '.lnk'))
assert.equal(links.length, 2)
function key(i) {
  const value = spawnSync('reg.exe', ['query', keys[i], '/reg:64'], { ...options, encoding: 'utf8' })
  if (value.error) throw value.error
  return value.status === 0 ? value.stdout : ''
}
function run(executable, args) {
  execFileSync(executable, args, { ...options, stdio: 'inherit' })
}
async function install(version) {
  const setup = join(root, name + '-Setup-' + version + '.exe')
  if (!existsSync(setup)) run(process.execPath, ['scripts/pack.mjs', '--fixture', suffix, version])
  run(setup, ['/S', '/currentuser', '/D=' + target])
  for (const file of [exe, uninstall, ...links]) assert.ok(existsSync(file), '找不到 ' + file)
  assert.ok(key(0).includes(target))
  assert.ok(key(1).includes(version) && key(1).includes(uninstall))
  assert.ok(!existsSync(copy), '残留安装器副本 ' + copy)
  console.log('已验证安装、卸载注册信息和快捷方式', version)
}
async function remove(purge = false, wizard = process.argv.includes('--wizard')) {
  if (wizard) {
    const script = await readFile('tests/uninstall-wizard.ps1', 'utf8')
    const dialog = spawn(uninstall, ['/currentuser'], { stdio: 'ignore' })
    dialog.unref()
    execFileSync('powershell.exe', ['-NoProfile', '-Command', script], {
      ...options,
      stdio: 'inherit',
      env: { ...process.env, WEIBO98_TEST_SUFFIX: suffix, WEIBO98_TEST_PURGE: purge ? '1' : '0' },
    })
  } else {
    run(uninstall, ['/S', '/currentuser', ...(purge ? ['--purge-groups'] : [])])
  }
  // The Windows uninstaller relaunches itself in a temporary location.
  for (let i = 0; i < 100 && (existsSync(uninstall) || key(0) || key(1)); i++) await pause(150)
  assert.equal(key(0), '')
  assert.equal(key(1), '')
  for (const file of [exe, uninstall, ...links, copy]) assert.ok(!existsSync(file), '卸载残留 ' + file)
}
for (const file of [root, profile, copy, ...links]) assert.ok(!existsSync(file))
assert.ok(!key(0) && !key(1))
await mkdir(root)
try {
  await install('1.0.0')
  assert.ok(existsSync(retired))
  await mkdir(partition, { recursive: true })
  await writeFile(group, '[{"name":"本机分组"}]')
  await writeFile(personal, 'untouched')
  await writeFile(sessionMarker, 'placeholder')
  const versionMarker = join(profile, 'cache-version')
  await writeFile(versionMarker, '1.0.0')
  await install('1.1.0')
  assert.ok(!existsSync(retired), '旧版本资源未删除')
  assert.equal(await readFile(sessionMarker, 'utf8'), 'placeholder')
  assert.equal(await readFile(personal, 'utf8'), 'untouched')
  const app = await _electron.launch({
    executablePath: exe,
    args: ['--user-data-dir=' + profile],
    timeout: 18000,
  })
  try {
    const page = await app.firstWindow()
    await page.locator('article').first().waitFor({ timeout: 10000 })
    assert.equal(await app.evaluate(({ app }) => app.getVersion()), '1.1.0')
    assert.equal(await app.evaluate(({ app }) => app.getName()), name)
    assert.equal(await readFile(versionMarker, 'utf8'), '1.1.0')
    assert.equal(await readFile(sessionMarker, 'utf8'), 'placeholder')
    console.log('升级后应用正常启动，旧文件已移除，会话标记和用户文件保留')
  } finally {
    await app.close()
  }
  await remove()
  assert.deepEqual(await readdir(target), ['user-note.txt'])
  assert.deepEqual(await readdir(profile), ['folders-123.json'])
  assert.equal(await readFile(group, 'utf8'), '[{"name":"本机分组"}]')
  console.log('普通卸载仅保留分组文件和个人文件')
  await rm(personal)
  await install('1.1.0')
  assert.ok(existsSync(group))
  await remove(true)
  assert.ok(!existsSync(profile))
  assert.ok(!existsSync(target))
  console.log('完全卸载通过，程序、数据、注册项、安装器副本和快捷方式均已移除')
} finally {
  if (existsSync(uninstall) && key(0).includes(target)) await remove(true, false)
  const actual = await realpath(root)
  if (
    dirname(actual) === (await realpath(testDir)) &&
    basename(actual) === 'install-' + suffix &&
    !key(0) &&
    !key(1)
  ) {
    await rm(actual, { recursive: true, force: true, maxRetries: 5 })
  }
}
