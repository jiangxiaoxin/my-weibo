import { uploadImages } from './image-upload.mjs'

const origin = 'https://weibo.com'
export function id(value) {
  if (!/^[1-9]\d{0,23}$/.test(String(value))) throw Error('无效的微博或用户编号')
  return String(value)
}
export function plain(text = '') {
  return String(text)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(
      /&(nbsp|amp|lt|gt|quot|#39);/g,
      (_, k) => ({ nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k],
    )
    .trim()
}
function photo(value) {
  try {
    const url = new URL(value, origin)
    if (
      /\.(sinaimg\.cn|weibocdn\.com)$/.test(url.hostname) &&
      ['http:', 'https:'].includes(url.protocol)
    ) {
      url.protocol = 'https:'
      return url.href
    }
  } catch {}
  return ''
}
export function user(u) {
  return {
    id: id(u.idstr || u.id || u.uid),
    name: u.screen_name || u.name || '微博用户',
    avatar: photo(u.avatar_large || u.profile_image_url || u.avatar_hd),
    following: !!Number(u.following),
    intro: plain(u.description),
    fans: u.followers_count,
  }
}
function streamURL(info) {
  const media = info?.media_info || {}
  return (
    [
      media.stream_url_hd,
      media.stream_url,
      media.mp4_hd_url,
      media.mp4_sd_url,
      ...Object.values(info?.urls || {}),
      ...(media.playback_list || []).map((p) => p.play_info?.url),
    ]
      .map(photo)
      .find(Boolean) || ''
  )
}
export function post(s, fav = false, nested = false) {
  if (!s?.user || (!s.user.id && !s.user.idstr)) return null
  const uid = user(s.user)
  const mid = id(s.idstr || s.mid || s.id)
  const pics = s.pic_infos ? Object.values(s.pic_infos) : s.pics || []
  const code = /^[a-zA-Z0-9]+$/.test(s.mblogid || '') ? s.mblogid : mid
  return {
    id: mid,
    url: origin + '/' + uid.id + '/' + code,
    user: uid,
    text: s.text_raw || plain(s.text),
    date: s.created_at,
    source: plain(s.source),
    pics: pics
      .map((p) => photo(p.large?.url || p.original?.url || p.url || p.bmiddle?.url))
      .filter(Boolean),
    stream: streamURL(s.page_info),
    video: s.page_info?.type === 'video',
    long: !!s.isLongText,
    fav: fav || !!Number(s.favorited),
    replies: s.comments_count,
    likes: s.attitudes_count,
    shares: s.reposts_count,
    quote:
      !nested && s.retweeted_status
        ? post(s.retweeted_status, false, true) || { text: '原微博已不可见' }
        : null,
  }
}
export function parseResponse(raw, status) {
  if (status === 401 || /^\s*</.test(raw)) throw Error('微博要求登录或验证，请重新扫码')
  if (status === 429) throw Error('请求过于频繁，请稍后刷新')
  let data
  try {
    data = JSON.parse(raw, (_, v, ctx) =>
      typeof v === 'number' && Number.isInteger(v) && !Number.isSafeInteger(v) ? ctx.source : v,
    )
  } catch {
    throw Error('无法解析微博返回的内容，请稍后重试')
  }
  if (data?.relation_display && !Number(data.ok)) throw Error('该用户的关注列表访问受限')
  if (status >= 400 || !data || (data.ok != null && Number(data.ok) !== 1) || data.error) {
    throw Error(
      plain(data?.msg || data?.message || data?.error || '微博请求失败，请检查登录状态').slice(
        0,
        140,
      ),
    )
  }
  return data
}
export function mutation(action, key) {
  const uid = id(key)
  const actions = {
    favorite: ['statuses/createFavorites', { id: uid }],
    unfavorite: ['statuses/destoryFavorites', { id: uid }],
    follow: ['friendships/create', { friend_uid: uid }],
    unfollow: ['friendships/destory', { uid }],
    block: ['statuses/filterUser', { uid, status: 1, interact: 1, follow: 1 }],
  }
  if (!Object.hasOwn(actions, action)) throw Error('不支持的操作')
  return actions[action]
}
// Only the built-in "all follows" and "latest" lists encode the signed-in owner.
// A custom list, an author in a post, or a public profile cannot establish identity.
function timelineOwner(payload) {
  const sections = payload?.groups ?? payload?.data?.groups
  if (!Array.isArray(sections)) return null
  const defaults = sections.find((s) => Number(s?.group_type) === 0)?.group
  if (!Array.isArray(defaults)) return null
  const owners = new Set()
  for (const group of defaults) {
    const uid = String(group?.uid ?? '')
    if (!/^[1-9]\d{0,23}$/.test(uid)) continue
    const gid = String(group.gid)
    if (gid === '10001' + uid || gid === '11000' + uid) owners.add(uid)
  }
  if (owners.size > 1) throw Error('微博返回的账号归属不一致，请重试登录识别')
  return owners.values().next().value ?? null
}

export function client(session) {
  async function writeToken() {
    const [cookie] = await session.cookies.get({ url: origin, name: 'XSRF-TOKEN' })
    if (!cookie?.value) throw Error('会话已失效，请重新扫码')
    return decodeURIComponent(cookie.value)
  }
  async function call(path, query = {}, body, form = false) {
    const url = new URL('/ajax/' + path, origin)
    url.search = new URLSearchParams(query)
    const headers = {
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json, text/plain, */*',
    }
    if (body) {
      headers['X-XSRF-TOKEN'] = await writeToken()
      headers['Content-Type'] = form
        ? 'application/x-www-form-urlencoded;charset=UTF-8'
        : 'application/json;charset=UTF-8'
    }
    const res = await session
      .fetch(url.href, {
        method: body ? 'POST' : 'GET',
        headers,
        credentials: 'include',
        cache: 'no-store',
        body: form ? new URLSearchParams(body).toString() : body && JSON.stringify(body),
        signal: AbortSignal.timeout(18000),
      })
      .catch(() => {
        throw Error('微博连接失败或超时，请检查网络后重试')
      })
    return parseResponse(await res.text(), res.status)
  }
  async function profile(uid) {
    const res = await call('profile/info', { uid: id(uid) })
    return user(res.data.user)
  }
  async function account() {
    // get_config may return just ab_test, even after a successful scan.
    const owner = timelineOwner(await call('feed/allGroups'))
    let accountId = owner
    let details
    if (!owner) {
      const data = (await call('config/get_config')).data
      const uid = data?.uid || data?.user?.idstr || data?.user?.id
      if (!uid || uid === '0' || [false, 0, '0'].includes(data?.login)) return null
      accountId = id(uid)
      if (data.user?.screen_name) details = user({ ...data.user, uid })
    }
    details ??= await profile(accountId)
    if (details.id !== accountId) throw Error('微博资料与当前账号不一致，请重试登录识别')
    return details
  }
  async function list(me, { kind, uid, cursor }) {
    let res, rows, next
    const page = Number(cursor || 1)
    if (kind === 'home') {
      res = await call('feed/friendstimeline', {
        list_id: '11000' + id(me),
        max_id: cursor || 0,
        count: 25,
      })
      rows = res.statuses ?? res.data?.statuses
      next = res.max_id_str || res.max_id || res.data?.max_id
    } else if (kind === 'favorites' || kind === 'profile') {
      if (!Number.isSafeInteger(page) || page < 1) throw Error('无效的页码')
      const fav = kind === 'favorites'
      res = await call(
        fav ? 'favorites/all_fav' : 'statuses/mymblog',
        fav ? { uid: id(me), page } : { uid: id(uid), page, feature: 0 },
      )
      rows = res.data?.list ?? res.data?.statuses ?? res.data
      next = page + 1
    } else throw Error('无效列表')
    if (!Array.isArray(rows)) throw Error('未收到微博列表，请重新登录或检查网页接口')
    const posts = rows
      .map((s) => post(s?.status?.user ? s.status : s?.mblog || s, kind === 'favorites'))
      .filter(Boolean)
    return {
      posts,
      next:
        rows.length && next && String(next) !== '0' && String(next) !== String(cursor)
          ? String(next)
          : '',
    }
  }
  async function comments({ mid, uid, latest }) {
    const res = await call('statuses/buildComments', {
      id: id(mid),
      uid: id(uid),
      is_reload: 1,
      is_show_bulletin: 2,
      is_mix: 0,
      count: 20,
      fetch_level: 0,
      flow: latest ? 1 : 0,
    })
    if (!Array.isArray(res.data)) throw Error('暂时无法读取评论')
    return res.data
      .filter((c) => c.user?.id)
      .map((c) => ({ user: user(c.user), text: c.text_raw || plain(c.text), date: c.created_at }))
  }
  async function longText(mid) {
    const r = await call('statuses/longtext', { id: id(mid) })
    if (!r.data?.longTextContent) throw Error('长文暂不可用，请查看原文')
    return plain(r.data.longTextContent)
  }
  async function change({ action, key }) {
    const [path, body] = mutation(action, key)
    const res = await call(path, {}, body)
    if (Number(res.ok) !== 1) throw Error('微博未确认操作，请刷新核对')
    return true
  }
  async function friends({ uid, cursor }) {
    const page = Number(cursor || 1)
    if (!Number.isSafeInteger(page) || page < 1) throw Error('页码无效')
    const res = await call('friendships/friends', { uid: id(uid), page })
    const data = res.data?.users ? res.data : res
    if (!Array.isArray(data.users)) throw Error('关注列表不可用或访问受限')
    return {
      users: data.users.map(user),
      next: data.users.length && Number(data.next_cursor) !== 0 ? String(page + 1) : '',
    }
  }
  async function publish({ kind, mid, text, images = [] }, me) {
    if (typeof text !== 'string' || !text.trim() || text.length > 2000)
      throw Error('请检查提交内容')
    if (!['publish', 'comment', 'repost'].includes(kind)) throw Error('不支持的操作')
    if (!Array.isArray(images) || (kind !== 'publish' && images.length))
      throw Error('仅原创微博支持添加图片')
    let picId = ''
    if (images.length) {
      await writeToken()
      picId = await uploadImages(session, me, images)
    }
    const path =
      kind === 'publish'
        ? 'statuses/update'
        : kind === 'comment'
          ? 'comments/create'
          : 'statuses/normal_repost'
    const body =
      kind === 'publish'
        ? {
            content: text,
            visible: 0,
            share_id: '',
            pic_id: picId,
            vote: '',
            media: '',
            screen_name: '',
            comment_ori: 0,
          }
        : {
            id: id(mid),
            comment: text,
            is_repost: 0,
            is_comment: 0,
            comment_ori: 0,
            pic_id: '',
            ...(kind === 'repost' ? { visible: 0 } : {}),
          }
    const r = await call(path, {}, body, true)
    if (Number(r.ok) !== 1) throw Error('微博未确认提交，请核实后再重试')
    if (kind === 'comment') return true
    const item = r.data?.status || r.statuses || r.data
    return item?.user && (item.idstr || item.id || item.mid) ? post(item) : null
  }
  async function messages() {
    const sources = [
      ['message/cmt', 'comments', 0],
      ['message/attitudes', 'attitudes', 1],
      ['statuses/mentions', 'statuses', 2],
      ['comments/mentions', 'comments', 2],
    ]
    const replies = await Promise.allSettled(
      sources.map(async ([path, key, category]) => {
        const result = await call(path, { max_id: 0 })
        const rows = result.data?.[key] ?? result[key]
        if (!Array.isArray(rows)) throw Error('消息列表暂时不可用')
        return rows.flatMap((row) => {
          const who = row.user || row.from_user
          if (!who?.id && !who?.idstr) return []
          const related = key === 'statuses' ? row : row.status || row.comment?.status || row.mblog
          const mid =
            row.idstr || row.id || row.mid || [who.id, related?.idstr, row.created_at].join('-')
          return [
            {
              id: path + ':' + mid,
              category,
              user: user(who),
              date: row.created_at,
              text:
                category === 1
                  ? row.comment
                    ? '赞了你的评论'
                    : '赞了你的微博'
                  : row.text_raw || plain(row.text),
              post: related ? post(related) : null,
            },
          ]
        })
      }),
    )
    const failed = replies.filter((r) => r.status === 'rejected')
    if (failed.length === sources.length) throw failed[0].reason
    return {
      items: replies
        .flatMap((r) => r.value || [])
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
      warning: failed.length ? '部分消息加载失败，请刷新重试' : '',
    }
  }
  return { account, profile, list, longText, comments, change, friends, publish, messages }
}
