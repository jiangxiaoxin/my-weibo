import { nextTick } from 'vue'
export function page(kind, group = '', author = null) {
  return {
    kind,
    group,
    author,
    posts: [],
    pending: [],
    friends: [],
    cursor: '',
    query: '',
    mid: '',
    top: 0,
    offset: 0,
  }
}

export function useNavigation({
  v,
  query,
  dlg,
  list,
  detail,
  busy,
  run,
  past,
  future,
  expanded,
  load,
  error,
  status,
}) {
  function remember() {
    v.value.top = list.value.scrollTop
    v.value.offset = detail.value.scrollTop
    return v.value
  }
  function history(forward = false) {
    if (busy.value) return
    const [from, to] = forward ? [future, past] : [past, future]
    if (!from.value.length) return
    to.value.push(remember())
    const previous = v.value
    v.value = from.value.pop()
    if (!forward && previous.inboxReturn)
      dlg.value = { type: 'inbox', stage: 'edit', ...previous.inboxReturn }
    query.value = v.value.query
    error.value = ''
    nextTick(() => {
      list.value.scrollTop = v.value.top
      detail.value.scrollTop = v.value.offset
    })
  }
  function go(kind, group = '', author = null) {
    run(async () => {
      const prev = remember()
      past.value.push(prev)
      if (past.value.length > 25) past.value.shift()
      future.value = []
      query.value = ''
      v.value = page(kind, group, author)
      if (kind === 'favorites') {
        expanded.value = true
        if (prev.kind === kind) {
          v.value.posts = prev.posts
          v.value.cursor = prev.cursor
        }
      }
      list.value.scrollTop = 0
      if (!v.value.posts.length) await load()
    })
  }
  function profile(u) {
    go('profile', '', u)
  }
  function find() {
    v.value.query = query.value.trim()
    list.value.scrollTop = 0
    status.value = v.value.query ? '仅搜索已加载内容' : '就绪'
  }

  function openMessage(item, inboxReturn) {
    if (!item.post || busy.value) return
    past.value.push(remember())
    if (past.value.length > 25) past.value.shift()
    future.value = []
    query.value = ''
    v.value = { ...page('message'), inboxReturn, posts: [item.post], mid: item.post.id }
  }
  return { history, go, profile, find, openMessage }
}
