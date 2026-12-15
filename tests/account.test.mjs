import { test } from 'node:test'
import assert from 'node:assert/strict'
import { client } from '../electron/weibo.mjs'

const defaults = [
  { gid: '10001123', uid: 123 },
  { gid: '11000123', uid: '123' },
]
function accountClient({
  groups = defaults,
  config = { ab_test: {} },
  profileId = '123',
  direct = true,
} = {}) {
  const calls = []
  const sessions = {
    fetch: async (url, options) => {
      const { pathname, searchParams } = new URL(url)
      calls.push(pathname)
      assert.equal(options.credentials, 'include')
      assert.equal(options.cache, 'no-store')
      assert.equal(options.method, 'GET')
      if (pathname === '/ajax/config/get_config') return Response.json({ ok: 1, data: config })
      if (pathname === '/ajax/feed/allGroups') {
        const payload = {
          groups: [
            { group_type: 1, group: [{ uid: 999, gid: '10001999' }] },
            { group_type: '0', group: groups },
          ],
        }
        return Response.json(direct ? { ok: 1, ...payload } : { ok: 1, data: payload })
      }
      assert.equal(pathname, '/ajax/profile/info')
      assert.equal(searchParams.get('uid'), '123')
      return Response.json({ ok: 1, data: { user: { id: profileId, screen_name: '测试昵称' } } })
    },
  }
  return { api: client(sessions), calls }
}

test('扫码后配置只有实验字段，从内置关注列表获取所属账号并验证资料', async () => {
  const { api, calls } = accountClient()
  const user = await api.account()
  assert.equal(user.id, '123')
  assert.equal(user.name, '测试昵称')
  assert.deepEqual(calls, ['/ajax/feed/allGroups', '/ajax/profile/info'])
})
test('识别嵌套列表中的最新微博分组', async () => {
  const { api } = accountClient({ direct: false, groups: [defaults[1]] })
  assert.equal((await api.account()).id, '123')
})
test('不把访客、自定义分组或其他用户的编号当成登录账号', async () => {
  const { api, calls } = accountClient({
    groups: [
      { gid: '100010', uid: 0 },
      { gid: '10001123', uid: 456 },
      { gid: '8888', uid: 123 },
    ],
  })
  assert.equal(await api.account(), null)
  assert.ok(!calls.includes('/ajax/profile/info'))
})
test('账号归属冲突或用户资料不匹配时拒绝切换账号', async () => {
  await assert.rejects(
    accountClient({ groups: [defaults[0], { gid: '11000456', uid: 456 }] }).api.account(),
    /归属不一致/,
  )
  await assert.rejects(accountClient({ profileId: '456' }).api.account(), /资料与当前账号不一致/)
})
test('缺少内置分组时兼容旧版账号配置并尊重退出状态', async () => {
  const config = { uid: '123', user: { id: 123, screen_name: '旧版账号' } }
  assert.equal((await accountClient({ groups: [], config }).api.account()).name, '旧版账号')
  for (const login of [false, 0, '0']) {
    assert.equal(await accountClient({ groups: [], config: { ...config, login } }).api.account(), null)
  }
})
