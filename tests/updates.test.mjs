import test from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, ref, reactive, computed, nextTick } from 'vue'
import { useUpdates } from '../src/features/updates.js'
import { page } from '../src/features/navigation.js'
import { setImmediate as flush } from 'node:timers/promises'
test('后台刷新保持阅读位置，首次同步静默，后续只提醒一次，退出停止检查', async (t) => {
  const scope = effectScope()
  const local = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => local.get(k), setItem: (k, v) => local.set(k, v) },
  })
  t.after(() => {
    scope.stop()
    Reflect.deleteProperty(globalThis, 'localStorage')
  })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const v = ref(page('home'))
  v.value.mid = '1'
  v.value.posts = [{ id: '1' }]
  const list = ref({ scrollTop: 128 })
  const me = ref({ id: '101' })
  const prefs = reactive({ interval: 5, sound: true })
  let rings = 0,
    requests = 0
  const ctx = {
    v,
    me,
    prefs,
    list,
    selected: ref(null),
    busy: ref(false),
    updated: ref(''),
    dlg: ref(null),
    status: ref(''),
    demo: computed(() => me.value.id === 'demo'),
    ring: () => rings++,
    fetchHome: async () => ({ posts: [{ id: '2' }, { id: '1' }] }),
    call: async () => ({
      items:
        ++requests === 1
          ? [{ id: 'old', category: 0 }]
          : [
              { id: 'new', category: 1 },
              { id: 'other', category: 2 },
            ],
    }),
  }
  const state = scope.run(() => useUpdates(ctx))
  await flush()
  assert.equal(rings, 0)
  assert.equal(state.total.value, 1)
  state.mark('old')
  assert.equal(state.total.value, 0)
  async function advance() {
    t.mock.timers.tick(300000)
    await flush()
  }
  await advance()
  assert.equal(list.value.scrollTop, 128)
  assert.equal(v.value.posts.length, 1)
  assert.equal(v.value.pending.length, 1)
  assert.equal(rings, 1)
  await advance()
  assert.equal(rings, 1)
  assert.equal(v.value.pending.length, 1)
  assert.equal(state.total.value, 2)
  state.reveal()
  assert.deepEqual(
    v.value.posts.map((p) => p.id),
    ['2', '1'],
  )
  assert.equal(v.value.mid, '1')
  assert.equal(list.value.scrollTop, 0)
  prefs.interval = 0
  await nextTick()
  await advance()
  assert.equal(requests, 3)
  me.value = { id: 'demo' }
  assert.equal(state.total.value, 0)
  assert.equal(state.seen.value.size, 0)
  await advance()
  assert.equal(requests, 3)
})
