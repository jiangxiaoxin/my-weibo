import { ref, computed, inject } from 'vue'
import { guest, sample, matches } from './data.js'
import { page, useNavigation } from './features/navigation.js'
import { useAccount } from './features/account.js'
import { useComments } from './features/comments.js'
import { useActions } from './features/actions.js'
import { useUpdates } from './features/updates.js'
import { usePreferences } from './features/preferences.js'
export const readerKey = Symbol('reader')
export const reader = () => inject(readerKey)
async function ipc(method, args) {
  if (!window.desktop) throw Error('请在桌面应用中登录')
  const r = await window.desktop.request(method, args)
  if (r.error) throw Error(r.error)
  return r.value
}

export function useReader() {
  const me = ref(guest),
    demo = computed(() => me.value.id === 'demo'),
    db = ref(sample()),
    groups = ref(db.value.groups)
  const v = ref(page('favorites', 'd0')),
    past = ref([]),
    future = ref([]),
    query = ref(''),
    expanded = ref(true)
  const busy = ref(false),
    error = ref(''),
    status = ref('就绪'),
    updated = ref(''),
    dlg = ref(null)
  const list = ref(),
    detail = ref(),
    latest = ref(false),
    comments = ref([]),
    commentMsg = ref(''),
    warning = ref('')
  const group = computed(() => groups.value.find((g) => g.id === v.value.group))
  const label = computed(() =>
    v.value.kind === 'friends'
      ? v.value.author.name + ' 的关注'
      : v.value.kind === 'message'
        ? '相关微博'
        : v.value.kind === 'profile'
          ? v.value.author.name + ' 的微博'
          : v.value.kind === 'home'
            ? '我的关注'
            : group.value?.name || (v.value.group === 'none' ? '未分组' : '全部收藏'),
  )
  const rows = computed(() =>
    v.value.posts.filter(
      (p) =>
        (v.value.kind !== 'favorites' || (p.fav && matches(groups.value, p.id, v.value.group))) &&
        [p.user.name, p.text, p.quote?.text]
          .join(' ')
          .toLowerCase()
          .includes(v.value.query.toLowerCase()),
    ),
  )
  const selected = computed(() => rows.value.find((p) => p.id === v.value.mid) || rows.value[0])
  const call = (method, data = {}) => ipc(method, { account: me.value.id, ...data })
  async function run(fn) {
    if (busy.value) return
    busy.value = true
    error.value = ''
    status.value = '正在处理…'
    try {
      await fn()
      if (status.value === '正在处理…') status.value = '就绪'
    } catch (e) {
      error.value = e.message
      status.value = '操作未完成'
    } finally {
      busy.value = false
    }
  }

  let homeRequest
  function fetchHome() {
    const owner = me.value.id
    if (homeRequest?.owner === owner) return homeRequest.promise
    const promise = call('list', { kind: 'home' }).finally(() => {
      if (homeRequest?.promise === promise) homeRequest = null
    })
    homeRequest = { owner, promise }
    return promise
  }
  async function load(more = false) {
    const t = v.value,
      uid = t.author?.id
    if (t.kind === 'message') return
    if (t.kind === 'friends') {
      const users = demo.value
        ? [
            ...new Map(
              db.value.posts
                .filter((p) => p.user.following && p.user.id !== uid)
                .map((p) => [p.user.id, p.user]),
            ).values(),
          ]
        : null
      const result = users
        ? { users }
        : await call('friends', { uid, cursor: more ? t.cursor : '' })
      const seen = new Set(more ? t.friends.map((u) => u.id) : [])
      const extra = result.users.filter((u) => !seen.has(u.id) && seen.add(u.id))
      t.friends = more ? [...t.friends, ...extra] : extra
      t.cursor = extra.length ? result.next : ''
      return
    }
    if (uid && !demo.value && !more) t.author = await call('profile', { uid }).catch(() => t.author)
    const result = demo.value
      ? {
          posts: db.value.posts.filter((p) =>
            uid
              ? p.user.id === uid
              : t.kind === 'favorites'
                ? p.fav
                : p.user.following || p.user.id === me.value.id,
          ),
        }
      : t.kind === 'home' && !more
        ? await fetchHome()
        : await call('list', { kind: t.kind, uid, cursor: more ? t.cursor : '' })
    const seen = new Set(more ? t.posts.map((p) => p.id) : [])
    const extra = result.posts.filter((p) => !seen.has(p.id) && seen.add(p.id))
    t.posts = more ? [...t.posts, ...extra] : extra
    t.cursor = more && !extra.length && result.posts.length ? '' : result.next
    if (!more) {
      t.pending = []
      t.mid = selected.value?.id || ''
      list.value.scrollTop = 0
    }
    updated.value = new Date().toTimeString().slice(0, 5)
  }

  const ctx = {
    me,
    demo,
    groups,
    db,
    v,
    past,
    future,
    query,
    expanded,
    busy,
    error,
    status,
    updated,
    dlg,
    list,
    detail,
    latest,
    comments,
    commentMsg,
    warning,
    group,
    label,
    rows,
    selected,
    run,
    load,
    ipc,
    call,
    fetchHome,
  }
  Object.assign(ctx, usePreferences(), useAccount(ctx), useNavigation(ctx), useComments(ctx))
  Object.assign(ctx, useActions(ctx), useUpdates(ctx))
  return ctx
}
