import { computed, ref, watch, onScopeDispose } from 'vue'
export const categories = ['评论和回复', '赞', '提到我']
export function uniqueNew(current, incoming) {
  const ids = new Set(current.map((i) => i.id))
  return incoming.filter((i) => !ids.has(i.id) && ids.add(i.id))
}
export function useUpdates({
  me,
  demo,
  db,
  selected,
  v,
  busy,
  call,
  fetchHome,
  updated,
  prefs,
  ring,
  list,
  dlg,
  status,
  openMessage,
  go,
}) {
  const inbox = ref([]),
    inboxNote = ref(''),
    syncing = ref(false),
    seen = ref(new Set()),
    pendingHome = ref(false)
  const counts = computed(() =>
    categories.map(
      (_, i) => inbox.value.filter((m) => m.category === i && !seen.value.has(m.id)).length,
    ),
  )
  const total = computed(() => counts.value.reduce((a, b) => a + b, 0))
  function mark(...ids) {
    if (ids.every((id) => seen.value.has(id))) return
    ids.forEach((id) => seen.value.add(id))
    if (seen.value.size > 5000) seen.value = new Set([...seen.value].slice(-5000))
    if (!demo.value)
      localStorage.setItem('read:' + me.value.id, JSON.stringify([...seen.value].slice(-5000)))
  }
  function readMessage(m, tab, top) {
    mark(m.id)
    if (!m.post) return
    dlg.value = null
    openMessage(m, { tab, top })
  }
  watch(selected, (p) => {
    if (p) mark(p.id)
  })
  let timer,
    epoch = 0,
    backoff = 1,
    initial = true
  async function sync() {
    if (syncing.value) return
    if (demo.value) {
      inbox.value = categories.map((_, i) => ({
        id: 'demo:' + i,
        category: i,
        user: db.value.posts[i + 1]?.user || me.value,
        text: ['好漂亮的风景！', '赞了你的微博', '分享给你看看'][i],
        post: db.value.posts[i],
      }))
      return
    }
    const token = epoch
    syncing.value = true
    try {
      const result = await call('messages')
      if (token !== epoch) return
      const incoming = uniqueNew(inbox.value, result.items)
      inbox.value = [...incoming, ...inbox.value].slice(0, 300)
      inboxNote.value = result.warning || ''
      if (!initial && incoming.some((m) => !seen.value.has(m.id)) && prefs.sound) ring()
      if (!result.warning) initial = false
    } catch (e) {
      if (token === epoch) inboxNote.value = e.message
    } finally {
      if (token === epoch) syncing.value = false
    }
  }
  function reveal() {
    const t = v.value
    if (t.kind !== 'home') {
      go('home')
      return
    }
    const extra = uniqueNew(t.posts, t.pending)
    t.posts = [...extra, ...t.posts]
    t.pending = []
    pendingHome.value = false
    list.value.scrollTop = 0
  }
  async function refreshHome(token) {
    const t = v.value
    const result = await fetchHome()
    if (token !== epoch || busy.value || v.value !== t || !prefs.interval) return
    if (t.kind !== 'home') {
      if (result.posts.length && lastHead && lastHead !== result.posts[0].id)
        pendingHome.value = true
      return
    }
    t.pending = uniqueNew(t.posts, [...result.posts, ...t.pending])
    if (!t.posts.length) t.cursor = result.next
    if (t.pending.length && !list.value.scrollTop && !dlg.value && !t.query) reveal()
    updated.value = new Date().toTimeString().slice(0, 5)
  }
  let lastHead = ''
  watch(
    () => v.value.kind === 'home' && v.value.posts[0]?.id,
    (id) => {
      if (id) {
        lastHead = id
        pendingHome.value = false
      }
    },
  )
  async function tick(token) {
    if (token !== epoch) return
    if (!busy.value) {
      const [result] = await Promise.allSettled([refreshHome(token), sync()])
      if (token !== epoch) return
      backoff = result.status === 'rejected' || inboxNote.value ? Math.min(8, backoff * 2) : 1
      if (result.status === 'rejected') status.value = '自动刷新失败，稍后重试'
    }
    schedule()
  }
  function schedule() {
    clearTimeout(timer)
    if (!demo.value && prefs.interval)
      timer = setTimeout(tick, 60000 * prefs.interval * backoff, epoch)
  }
  watch(() => prefs.interval, schedule)
  watch(
    () => me.value.id,
    (id) => {
      epoch++
      initial = true
      syncing.value = false
      backoff = 1
      inbox.value = []
      inboxNote.value = ''
      pendingHome.value = false
      lastHead = ''
      seen.value = new Set(demo.value ? [] : JSON.parse(localStorage.getItem('read:' + id) || '[]'))
      if (!demo.value && prefs.interval) sync()
      schedule()
    },
    { immediate: true, flush: 'sync' },
  )
  onScopeDispose(() => {
    epoch++
    clearTimeout(timer)
  })
  return {
    inbox,
    inboxNote,
    syncing,
    sync,
    seen,
    mark,
    readMessage,
    total,
    counts,
    reveal,
    pendingHome,
  }
}
