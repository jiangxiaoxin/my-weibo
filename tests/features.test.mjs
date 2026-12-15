import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, writeFile, readFile, mkdir, rm } from 'node:fs/promises'
import { client, post } from '../electron/weibo.mjs'
import { uniqueNew } from '../src/features/updates.js'
import { nextVersion, publish } from '../scripts/release.mjs'
import { iconBitmap } from '../scripts/icon.mjs'

const author = { id: 101, screen_name: '测试' }
const status = { idstr: '1234567890123456789', user: author, text_raw: '正文' }
function fake(handle) {
  return client({
    cookies: { get: async () => [{ value: 'test' }] },
    fetch: async (url, options) => Response.json(handle(new URL(url), options)),
  })
}
test('定时刷新按编号去重，保留现有顺序', () => {
  assert.deepEqual(uniqueNew([{ id: 'a' }], [{ id: 'b' }, { id: 'a' }, { id: 'b' }, { id: 'c' }]), [
    { id: 'b' },
    { id: 'c' },
  ])
})
test('视频仅接受微博媒体域名，支持原文与转发', () => {
  const video = {
    type: 'video',
    media_info: {
      stream_url_hd: 'https://bad.invalid/a',
      stream_url: 'http://f.video.weibocdn.com/a.mp4',
    },
  }
  const p = post({ ...status, page_info: video, retweeted_status: { ...status, page_info: video } })
  assert.equal(p.stream, 'https://f.video.weibocdn.com/a.mp4')
  assert.equal(p.quote.stream, p.stream)
})
test('关注列表只读取指定用户，正确处理分页及隐私限制', async () => {
  const api = fake((url) => {
    assert.equal(url.searchParams.get('uid'), '101')
    return { ok: 1, users: [author], next_cursor: url.searchParams.get('page') === '1' ? 99 : 0 }
  })
  assert.equal((await api.friends({ uid: 101 })).next, '2')
  assert.equal((await api.friends({ uid: 101, cursor: '2' })).next, '')
  await assert.rejects(
    fake(() => ({ ok: 0, relation_display: true })).friends({ uid: 101 }),
    /受限/,
  )
})
test('消息合并评论、点赞及两类提及，个别请求失败时保留其他消息', async () => {
  const api = fake((url) => {
    const item = { idstr: '21', user: author, status, text_raw: '测试消息' }
    if (url.pathname.endsWith('/cmt')) return { data: { comments: [item] } }
    if (url.pathname.endsWith('/attitudes')) return { data: { attitudes: [item] } }
    if (url.pathname.includes('statuses')) return { data: { statuses: [status] } }
    return { ok: 0 }
  })
  const { items, warning } = await api.messages()
  assert.equal(items.length, 3)
  assert.equal(new Set(items.map((i) => i.id)).size, 3)
  assert.ok(items.every((i) => i.post.id === status.idstr))
  assert.ok(warning)
})
test('三种发送操作只提交一次，转发与评论不连带发出其他互动', async () => {
  const sent = []
  const api = fake((url, opts) => {
    const data = new URLSearchParams(opts.body)
    sent.push(url.pathname)
    assert.equal(opts.method, 'POST')
    assert.equal(data.get('comment') || data.get('content'), '你好 & 朋友')
    if (data.get('comment')) {
      assert.equal(data.get('id'), status.idstr)
      assert.equal(data.get('is_comment'), '0')
      assert.equal(data.get('is_repost'), '0')
    }
    return { ok: 1, data: status }
  })
  for (const kind of ['publish', 'repost', 'comment'])
    await api.publish({ kind, mid: status.idstr, text: '你好 & 朋友' })
  assert.deepEqual(sent, [
    '/ajax/statuses/update',
    '/ajax/statuses/normal_repost',
    '/ajax/comments/create',
  ])
  await assert.rejects(api.publish({ kind: 'comment', text: ' ', mid: status.idstr }))
  assert.equal(sent.length, 3)
})
test('正式打包失败回滚，禁止覆盖已有安装包，成功同步两个版本文件', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'weibo98-version-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const stage = join(root, 'stage')
  await mkdir(stage)
  const version = nextVersion('0.1.9')
  assert.equal(version, '0.1.10')
  for (const file of ['package.json', 'package-lock.json'])
    await writeFile(
      join(root, file),
      JSON.stringify({ version: '0.1.9', packages: { '': { version: '0.1.9' } } }),
    )
  const read = async (file) => JSON.parse(await readFile(join(root, file), 'utf8'))
  await assert.rejects(publish(stage, root, version, root))
  assert.equal((await read('package.json')).version, '0.1.9')
  const name = 'Weibo98-Setup-' + version + '.exe'
  await writeFile(join(stage, name), 'fixture')
  await publish(stage, root, version, root)
  assert.equal((await read('package-lock.json')).packages[''].version, version)
  assert.equal((await read('package.json')).version, version)
  await assert.rejects(publish(stage, root, version, root))
  assert.equal(await readFile(join(root, name), 'utf8'), 'fixture')
})
test('托盘图标使用透明背景的像素图', () => {
  const b = iconBitmap(32)
  assert.equal(b.length, 4096)
  assert.equal(b[3], 0)
  assert.ok(b.includes(255))
})
