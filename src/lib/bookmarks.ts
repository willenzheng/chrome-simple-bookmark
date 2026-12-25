/**
 * 标签书签的领域逻辑 + chrome.bookmarks 数据层。
 *
 * 标签约定：标题里的 `#标签` 就是标签。
 *   "Google #搜索 #工具"  ->  { cleanTitle: "Google", tags: ["搜索", "工具"] }
 */

import { pinyin } from 'pinyin-pro'

/** 「无标签」虚拟标签的哨兵值，不会和真实标签冲突 */
export const UNTAGGED_TAG = '__untagged__'

/** 匹配 `#xxx`，遇到 `#` 或空白就结束（所以 `#a#b` 会解析成两个标签） */
const TAG_PATTERN = /#([^#\s]+)/g

export interface BookmarkItem {
  id: string
  url: string
  /** 浏览器里存的原样标题，含 #标签 */
  title: string
  /** 去掉 #标签 之后的标题 */
  cleanTitle: string
  tags: string[]
  dateAdded?: number
  parentId?: string
  /**
   * 书签所在的完整文件夹路径，从浏览器顶层书签文件夹到直接父文件夹。
   * 例如 ["书签栏", "开发", "前端"]；最外层的合成根节点不计入。
   */
  folderPath: string[]
}

/** 从标题里解析出标签数组 */
export function parseTags(title: string): string[] {
  return (title.match(TAG_PATTERN) ?? []).map((raw) => raw.slice(1))
}

/** 去掉标题里的所有 #标签 */
export function stripTags(title: string): string {
  return title.replace(TAG_PATTERN, '').trim()
}

/** 把标题和标签拼回浏览器里保存的格式 */
export function formatTitle(cleanTitle: string, tags: string[]): string {
  return [cleanTitle.trim(), ...tags.map((tag) => `#${tag}`)]
    .filter(Boolean)
    .join(' ')
}

/** 规范化用户输入的标签：去掉多余的 # 和首尾空白 */
export function normalizeTagInput(raw: string): string {
  return raw.trim().replace(/^#+/, '')
}

/**
 * 规范化用户输入的书签网址。
 * 没写协议时默认补 `https://`；无法解析成 URL 时返回 null。
 */
export function normalizeBookmarkUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // "localhost:3000" 这类输入会被 URL 误认成协议，只有带 "://"
  // 或常见无斜杠协议（mailto: 等）时才当作已经写好了协议。
  const hasScheme =
    /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ||
    /^(mailto|javascript|data|about|blob):/i.test(trimmed)
  const candidate = hasScheme ? trimmed : `https://${trimmed}`

  try {
    return new URL(candidate).href
  } catch {
    return null
  }
}

/** 递归展开书签树，只保留真正有 URL 的书签 */
export function flattenBookmarks(
  nodes: readonly chrome.bookmarks.BookmarkTreeNode[],
): BookmarkItem[] {
  const items: BookmarkItem[] = []

  const visit = (
    currentNodes: readonly chrome.bookmarks.BookmarkTreeNode[],
    folderPath: string[],
  ) => {
    for (const node of currentNodes) {
      if (node.url) {
        items.push({
          id: node.id,
          url: node.url,
          title: node.title,
          cleanTitle: stripTags(node.title),
          tags: parseTags(node.title),
          dateAdded: node.dateAdded,
          parentId: node.parentId,
          folderPath,
        })
      }

      if (node.children) {
        // 最外层的合成根节点没有 parentId，它的标题不属于书签所在文件夹。
        const childFolderPath =
          node.parentId === undefined
            ? folderPath
            : [...folderPath, node.title || '（未命名文件夹）']
        visit(node.children, childFolderPath)
      }
    }
  }

  visit(nodes, [])
  return items
}

/**
 * 标签排序：中文按拼音、英文按字母，**两者混在一起排**。
 *
 * 做法是把标签转成一个「罗马化排序键」，再统一比这个键：
 *   开发   -> "kai fa"
 *   apple -> "apple"
 *   笔记2  -> "bi ji 2"
 *
 * 两个关键点：
 *
 * 1. **汉字音节之间要插空格**。不然「娱乐」(yule) 会和「阅读」(yuedu) 比成
 *    `yule` > `yuedu`（第 3 个字符 l > e），但按字比拼音应该是 yu < yue，
 *    也就是「娱乐」在前。空格比所有字母数字都小，插进去就等价于按字比较。
 *
 * 2. **非汉字字符要攒在一起**，不能一个个拆开。否则 "2024" 会变成
 *    "2 0 2 4"，`numeric` 的自然序就失效了（"1 0" 会排在 "2" 前面）。
 *
 * 用 pinyin-pro 而不是 tiny-pinyin：后者是逐字查表、不分词，
 * 20 个常用多音字词里错了 11 个（娱乐→yulao、重庆→zhongqing、银行→yinxing）。
 */
function tagSortKey(tag: string): string {
  const chars = [...tag]
  const syllables = pinyin(tag, { toneType: 'none', type: 'array' })
  const tokens: string[] = []
  let plain = ''

  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i]
    const syllable = syllables[i] ?? char

    if (syllable !== char) {
      // 汉字：先把攒着非汉字冲出去，再放拼音音节
      if (plain) {
        tokens.push(plain)
        plain = ''
      }
      tokens.push(syllable)
    } else {
      plain += char
    }
  }
  if (plain) tokens.push(plain)

  return tokens.join(' ').toLowerCase()
}

/**
 * 只比排序键，所以固定用英文 locale + numeric。
 * `numeric` 让「笔记2」排在「笔记10」前面。
 */
const tagCollator = new Intl.Collator('en', { numeric: true })

/** 首字母分组的标签：A-Z，数字和符号归到 # */
export type TagInitial = string

/** 从排序键取首字母：a-z 取大写，其余（数字、符号、转不出拼音的汉字）归到 `#` */
function initialFromKey(key: string): TagInitial {
  const first = key.charAt(0)
  return first >= 'a' && first <= 'z' ? first.toUpperCase() : '#'
}

/**
 * 取标签的首字母，用来在侧栏里分组。
 * 中文取拼音首字母（参考 -> C），英文取首字母（AI -> A），
 * 数字和符号归到 `#`（2024总结 -> #）。
 */
export function tagInitial(tag: string): TagInitial {
  return initialFromKey(tagSortKey(tag))
}

export interface TagCount {
  tag: string
  count: number
  /** 首字母分组用，见 tagInitial */
  initial: TagInitial
}

/** 统计每个标签下的书签数量，按「中文拼音 + 英文」混排返回 */
export function countTags(bookmarks: readonly BookmarkItem[]): TagCount[] {
  const counts = new Map<string, number>()

  for (const bookmark of bookmarks) {
    for (const tag of bookmark.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }

  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count, key: tagSortKey(tag) }))
    .sort(
      (a, b) =>
        tagCollator.compare(a.key, b.key) ||
        // 排序键相同（比如只差大小写）时给个确定的次序
        a.tag.localeCompare(b.tag, 'zh-Hans-CN'),
    )
    .map(({ tag, count, key }) => ({
      tag,
      count,
      initial: initialFromKey(key),
    }))
}

/**
 * 按首字母把已经排好序的标签切成连续的分组，给侧栏渲染小标题用。
 *
 * 之所以按「连续段」切而不是按首字母归并：极少数汉字 pinyin-pro 转不出来会原样保留，
 * 它们的排序键以汉字开头，会排到所有字母后面去，归到 `#` 但和前面的 `#` 不挨着。
 * 按连续段切可以保证每个分组在视觉上永远是挨着的一坨。
 */
export function groupTagsByInitial(
  tags: readonly TagCount[],
): { initial: TagInitial; tags: TagCount[] }[] {
  const groups: { initial: TagInitial; tags: TagCount[] }[] = []

  for (const entry of tags) {
    const last = groups[groups.length - 1]
    if (last && last.initial === entry.initial) {
      last.tags.push(entry)
    } else {
      groups.push({ initial: entry.initial, tags: [entry] })
    }
  }

  return groups
}

/** Fisher–Yates 洗牌：返回打乱后的新数组，不修改入参 */
export function shuffleList<T>(items: readonly T[]): T[] {
  const shuffled = [...items]
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

export interface FilterOptions {
  selectedTags: readonly string[]
  searchQuery: string
}

/**
 * 标签 + 搜索双重过滤。
 * 多选标签时取交集：书签必须同时包含所有选中标签。
 */
export function filterBookmarks(
  bookmarks: readonly BookmarkItem[],
  { selectedTags, searchQuery }: FilterOptions,
): BookmarkItem[] {
  // 搜索是**全局**的：一旦有搜索词就忽略标签筛选，不再局限于当前选中的标签。
  // 这与「点标签会清空搜索词」是对称的 —— 标签筛选和搜索不同时生效。
  const query = searchQuery.trim().toLowerCase()
  if (query) {
    return bookmarks.filter(
      (bookmark) =>
        bookmark.cleanTitle.toLowerCase().includes(query) ||
        bookmark.url.toLowerCase().includes(query) ||
        bookmark.tags.some((tag) => tag.toLowerCase().includes(query)),
    )
  }

  if (selectedTags.length === 0) return [...bookmarks]

  return selectedTags.includes(UNTAGGED_TAG)
    ? bookmarks.filter((bookmark) => bookmark.tags.length === 0)
    : bookmarks.filter((bookmark) =>
        selectedTags.every((tag) => bookmark.tags.includes(tag)),
      )
}

/* ------------------------------------------------------------------ *
 * chrome.bookmarks 封装
 * 在普通浏览器里跑 `npm run dev` 时 chrome 相关 API 不存在，
 * 这里做降级处理，让页面不会直接崩掉。
 * ------------------------------------------------------------------ */

const bookmarksApi =
  typeof chrome !== 'undefined' && chrome.bookmarks ? chrome.bookmarks : null

/** chrome.bookmarks 是否可用（在扩展环境里为 true） */
export const isBookmarksApiAvailable = bookmarksApi !== null

export async function loadBookmarks(): Promise<BookmarkItem[]> {
  if (!bookmarksApi) return []
  const tree = await bookmarksApi.getTree()
  return flattenBookmarks(tree)
}

/** 更新书签的标题和/或网址 */
export async function updateBookmark(
  id: string,
  changes: { title?: string; url?: string },
): Promise<void> {
  if (!bookmarksApi) return
  await bookmarksApi.update(id, changes)
}

/** 从浏览器里彻底删掉一个书签（不是删标签，是整个条目没了） */
export async function removeBookmark(id: string): Promise<void> {
  if (!bookmarksApi) return
  await bookmarksApi.remove(id)
}

/** 订阅所有书签变更事件，返回取消订阅函数 */
export function subscribeToBookmarkChanges(onChange: () => void): () => void {
  if (!bookmarksApi) return () => {}

  const { onChanged, onCreated, onRemoved, onMoved, onChildrenReordered } =
    bookmarksApi

  onChanged.addListener(onChange)
  onCreated.addListener(onChange)
  onRemoved.addListener(onChange)
  onMoved.addListener(onChange)
  onChildrenReordered.addListener(onChange)

  return () => {
    onChanged.removeListener(onChange)
    onCreated.removeListener(onChange)
    onRemoved.removeListener(onChange)
    onMoved.removeListener(onChange)
    onChildrenReordered.removeListener(onChange)
  }
}
