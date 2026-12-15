import { readFile, writeFile, link, unlink, open } from 'node:fs/promises'
import { join } from 'node:path'

export function nextVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) throw Error('正式版本应为三段数字')
  return match[1] + '.' + match[2] + '.' + (Number(match[3]) + 1)
}

// Publish only a completed installer. An existing release must never be overwritten.
export async function publish(stage, root, version, project = '.') {
  const filename = 'Weibo98-Setup-' + version + '.exe'
  const lockPath = join(root, '.publish.lock')
  const lock = await open(lockPath, 'wx')
  const undo = []
  try {
    const files = await Promise.all(
      ['package.json', 'package-lock.json'].map(async (name) => {
        const file = join(project, name)
        const raw = await readFile(file, 'utf8')
        const data = JSON.parse(raw)
        if (nextVersion(data.version) !== version) throw Error('版本已变更，请重新打包')
        data.version = version
        if (data.packages) data.packages[''].version = version
        return { file, raw, data }
      }),
    )
    for (const { file, raw, data } of files) {
      undo.push(() => writeFile(file, raw))
      await writeFile(file, JSON.stringify(data, null, 2) + '\n')
    }
    await link(join(stage, filename), join(root, filename))
  } catch (e) {
    await Promise.all(undo.map((fn) => fn()))
    throw e
  } finally {
    await lock.close()
    await unlink(lockPath)
  }
}
