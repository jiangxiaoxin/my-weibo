import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { client } from '../electron/weibo.mjs'
import { maxImageBytes, maxImages } from '../electron/image-format.mjs'
import { composeText, hasDraft } from '../src/features/compose.js'

const me = { id: '123', name: '测试 & 用户' }
const jpg = await readFile(new URL('../public/demo/1.jpg', import.meta.url))
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64')
const post = { kind: 'publish', text: '图片 & 文字', images: [jpg, png, gif] }
function fixture(responses, loggedIn = true) {
  const calls = []
  const api = client({
    cookies: { get: async () => (loggedIn ? [{ value: 'test' }] : []) },
    fetch: async (address, options) => {
      calls.push({ url: new URL(address), ...options })
      return Response.json(responses.shift())
    },
  })
  return { calls, api }
}

test('图片也计入未发送的草稿，核对页使用最终发送的文字', () => {
  const draft = { type: 'publish', text: ' ', images: [] }
  assert.equal(hasDraft(draft), false)
  assert.equal(composeText(draft), '')
  draft.images.push({ name: '本机图片' })
  assert.equal(hasDraft(draft), true)
  assert.equal(composeText(draft), '分享图片')
  draft.text = '  周末  '
  assert.equal(composeText(draft), '周末')
})

test('按选择顺序上传原文件，仅在全部成功后提交一次图文微博', async () => {
  const { api, calls } = fixture([
    { pic: { pid: 'first' } },
    { pic: { pid: 'second' } },
    { pic: { pid: 'third' } },
    {
      ok: 1,
      data: {
        idstr: '989',
        user: { id: me.id },
        text_raw: post.text,
        pic_infos: { first: { large: { url: 'https://wx1.sinaimg.cn/large/first.jpg' } } },
      },
    },
  ])
  const item = await api.publish({ ...post, uid: '456', nick: '错误账号' }, me)
  assert.deepEqual(item.pics, ['https://wx1.sinaimg.cn/large/first.jpg'])
  assert.equal(calls.length, 4)
  for (const [i, bytes] of post.images.entries()) {
    const { url, method, body, headers, credentials, redirect } = calls[i]
    assert.equal(url.origin + url.pathname, 'https://picupload.weibo.com/interface/upload.php')
    assert.equal(method, 'POST')
    assert.equal(credentials, 'include')
    assert.equal(redirect, 'error')
    assert.equal(headers['Content-Type'], 'application/octet-stream')
    assert.equal(headers['X-XSRF-TOKEN'], undefined)
    assert.deepEqual(body, bytes)
    assert.equal(url.searchParams.get('uid'), me.id)
    assert.equal(url.searchParams.get('nick'), me.name)
    assert.equal(url.searchParams.get('file_size'), String(bytes.length))
    assert.equal(url.searchParams.get('cs'), String(crc32(bytes)))
    assert.equal(url.searchParams.get('raw_md5'), createHash('md5').update(bytes).digest('hex'))
  }
  assert.equal(calls[3].url.pathname, '/ajax/statuses/update')
  const form = new URLSearchParams(calls[3].body)
  assert.equal(form.get('content'), post.text)
  assert.deepEqual(JSON.parse(form.get('pic_id')), [
    { type: 'image/jpeg', pid: 'first' },
    { type: 'image/png', pid: 'second' },
    { type: 'image/gif', pid: 'third' },
  ])
})

test('上传失败或缺少有效编号时不再上传剩余图片，不发布纯文字', async () => {
  for (const failure of [{ ok: 0, pic: { pid: 'error' } }, {}, { pic: { pid: '<bad>' } }]) {
    const { api, calls } = fixture([{ pic: { pid: 'first' } }, failure])
    await assert.rejects(api.publish(post, me), /第 2 张图片上传失败/)
    assert.equal(calls.length, 2)
  }
})

test('图片无效、超限、账号不可用或非原创微博时绝不开始上传', async () => {
  const { api, calls } = fixture([])
  for (const images of [
    [jpg, new Uint8Array()],
    [jpg, 'C:/test.jpg'],
    [jpg, Buffer.from('fake')],
    [new Uint8Array(maxImageBytes + 1)],
    Array(maxImages + 1).fill(jpg),
    null,
  ]) {
    await assert.rejects(api.publish({ ...post, images }, me))
  }
  for (const kind of ['repost', 'comment'])
    await assert.rejects(api.publish({ ...post, kind, mid: '123' }, me), /原创微博/)
  await assert.rejects(api.publish(post), /登录/)
  assert.equal(calls.length, 0)
  const expired = fixture([], false)
  await assert.rejects(expired.api.publish(post, me), /会话/)
  assert.equal(expired.calls.length, 0)
})
