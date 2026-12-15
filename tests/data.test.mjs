import { test } from 'node:test'
import assert from 'node:assert/strict'
import { post, parseResponse, client, mutation } from '../electron/weibo.mjs'
import { assign, edit, matches } from '../src/data.js'

test('分组可多选，删除分组不会丢失其他分组', () => {
  let groups = edit([], 'new', '1', '第一组')
  groups = edit(groups, 'new', '2', '第二组')
  assert.throws(() => edit(groups, 'new', '3', '第一组'))
  groups = assign(groups, '100', ['1', '2'])
  assert.equal(matches(groups, '100', 'none'), false)
  assert.equal(matches(groups, '100', '2'), true)
  groups = edit(groups, 'rename', '1', '改名')
  assert.equal(groups[0].name, '改名')
  groups = edit(groups, 'delete', '1')
  assert.equal(matches(groups, '100', '2'), true)
  assert.equal(matches(assign(groups, '100', []), '100', 'none'), true)
})
const raw = {
  idstr: '1234',
  user: { id: 100, screen_name: '测试', following: 1 },
  text: '正文<br>第二行',
  pic_infos: {
    a: { large: { url: '//wx2.sinaimg.cn/large/a.jpg' } },
    b: { url: 'https://example.org/b' },
  },
}
test('微博纯文本、图片域名与转发', () => {
  const p = post({ ...raw, retweeted_status: raw }, true)
  assert.equal(p.quote.text, '正文\n第二行')
  assert.deepEqual(p.pics, ['https://wx2.sinaimg.cn/large/a.jpg'])
  assert.equal(p.fav, true)
  assert.equal(p.user.following, true)
  assert.equal(post({ deleted: 1 }), null)
})
test('保留长编号并处理异常响应', () => {
  assert.equal(parseResponse('{"max_id":1234567890123456789}', 200).max_id, '1234567890123456789')
  assert.throws(() => parseResponse('<html>', 200), /登录/)
  assert.throws(() => parseResponse('{"ok":0,"msg":"拒绝"}', 200), /拒绝/)
  assert.throws(() => parseResponse('{}', 429), /频繁/)
  assert.throws(() => mutation('follow', 'a/b'))
  assert.throws(() => mutation('unknown', '123'))
  assert.deepEqual(mutation('block', '123')[1], { uid: '123', status: 1, interact: 1, follow: 1 })
})
test('三种列表分页与空页终止', async () => {
  const queue = [
    { statuses: [raw], max_id_str: '882' },
    { data: [{ status: raw }] },
    { data: { list: [] } },
  ]
  const api = client({
    fetch: async (url) => {
      assert.equal(new URL(url).host, 'weibo.com')
      return Response.json(queue.shift())
    },
  })
  assert.equal((await api.list('88', { kind: 'home' })).next, '882')
  const fav = await api.list('88', { kind: 'favorites', cursor: '3' })
  assert.equal(fav.next, '4')
  assert.equal(fav.posts[0].fav, true)
  assert.equal((await api.list('88', { kind: 'profile', uid: '22' })).next, '')
})
test('写入需明确成功，不重试不确定的结果', async () => {
  const calls = []
  const api = client({
    cookies: { get: async () => [{ value: 'test' }] },
    fetch: async (url, opts) => {
      calls.push([new URL(url).pathname, JSON.parse(opts.body)])
      return Response.json({})
    },
  })
  await assert.rejects(api.change({ action: 'unfollow', key: '77' }), /未确认/)
  assert.deepEqual(calls, [['/ajax/friendships/destory', { uid: '77' }]])
})
