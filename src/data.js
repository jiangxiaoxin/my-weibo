export const guest = { id: 'demo', name: '小林', avatar: './cat.svg' }
export function sample() {
  const entries = [
    [
      '山海之间',
      '清晨的日照金山，等了三天终于看到了。\n第一缕阳光落在雪山上，整个山谷都亮了起来。\n#日照金山#  #风光摄影#',
      '08:26',
    ],
    ['阿远的旅行', '冬天的湖边，安静得像一幅画。', '07:42'],
    ['小鹿同学', '周末去了一趟京都。', '07:18'],
    ['胶片日记', '用老相机记录街头的光影。', '06:54'],
    ['林间漫步', '雨后的森林，空气格外清新。', '06:33'],
    ['北方以北', '雪后的长白山。', '06:18'],
    ['云上风景', '在山顶等一场日落。', '06:12'],
    ['城市漫游', '傍晚的老街，灯刚刚亮起来。', '06:02'],
    ['山海之间', '出发前的准备，看看摄影包里有什么。', '05:32'],
    ['小鹿同学', '今天把照片洗出来了。', '05:10'],
  ]
  const posts = entries.map(([name, text, date], i) => {
    const n = entries.findIndex((r) => r[0] === name)
    return {
      id: String(i + 100),
      text,
      date,
      fav: i !== 9,
      pics: i ? [] : ['./demo/0.jpg'],
      user: {
        id: String(n + 1),
        name,
        avatar: './demo/' + n + '.jpg',
        following: ![3, 6].includes(n),
      },
    }
  })
  const groups = ['摄影旅行', '数码科技', '生活随笔'].map((name, i) => ({
    name,
    id: 'd' + i,
    ids: i === 0 ? posts.slice(0, 8).map((p) => p.id) : i === 1 ? ['108'] : [],
  }))
  return { posts, groups }
}
export function assign(groups, mid, ids) {
  return groups.map((g) => ({
    ...g,
    ids: [...g.ids.filter((i) => i !== mid), ...(ids.includes(g.id) ? [mid] : [])],
  }))
}
export function matches(groups, mid, gid) {
  if (!gid) return true
  if (gid === 'none') return !groups.some((g) => g.ids.includes(mid))
  return groups.some((g) => g.id === gid && g.ids.includes(mid))
}
export function edit(groups, action, id, name = '') {
  name = name.trim()
  if (action === 'delete') return groups.filter((g) => g.id !== id)
  if (!name || name.length > 24 || ['未分组', '全部收藏'].includes(name))
    throw Error('请输入有效的分组名（1 至 24 字）')
  if (groups.some((g) => g.id !== id && g.name === name)) throw Error('分组名称已存在')
  return action === 'rename'
    ? groups.map((g) => (g.id === id ? { ...g, name } : g))
    : [...groups, { id, name, ids: [] }]
}
export function time(value, full = false) {
  const d = new Date(value)
  if (!value || isNaN(d)) return value || ''
  return d.toLocaleString('sv-SE').slice(full ? 0 : 5, 16)
}
