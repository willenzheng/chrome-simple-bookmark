import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'

/**
 * 选中的标签、搜索词和滚动位置要跨新标签页 / 刷新记住，
 * 但下次打开浏览器时重置。
 * 所以不用 localStorage，而是用 chrome.storage.session：
 * 它只存在于本次浏览器会话的内存里，浏览器一重启就清空。
 */
const SELECTED_TAGS_KEY = 'bookmark-session-selected-tags'
const SEARCH_QUERY_KEY = 'bookmark-session-search-query'
const SCROLL_TOP_KEY = 'bookmark-session-scroll-top'

/** 滚动停下来多久后写入会话存储（页面隐藏时还会立刻 flush 一次） */
const SCROLL_SAVE_DELAY_MS = 150

export interface SessionViewState {
  selectedTags: string[]
  searchQuery: string
  scrollTop: number
}

function hasChromeSessionStorage(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.storage?.session?.get === 'function'
  )
}

function parseSelectedTags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [
    ...new Set(
      value.filter(
        (tag): tag is string => typeof tag === 'string' && tag.length > 0,
      ),
    ),
  ]
}

function parseScrollTop(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : 0
}

function parseSearchQuery(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function toSessionViewState(
  selectedTags: unknown,
  searchQuery: unknown,
  scrollTop: unknown,
): SessionViewState {
  const query = parseSearchQuery(searchQuery)
  return {
    // 搜索是全局的：有搜索词时标签筛选不生效，两者不能同时高亮
    selectedTags: query.trim() ? [] : parseSelectedTags(selectedTags),
    searchQuery: query,
    scrollTop: parseScrollTop(scrollTop),
  }
}

function parseStoredValue(raw: string | null): unknown {
  if (raw === null) return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

/**
 * 读会话内记住的视图状态。
 * 会话存储里可能是旧数据或者坏数据：认不出来就回落到默认值，
 * 不能让一次读取把整个新标签页弄坏。
 */
async function readSessionViewState(): Promise<SessionViewState> {
  try {
    if (hasChromeSessionStorage()) {
      const stored = await chrome.storage.session.get([
        SELECTED_TAGS_KEY,
        SEARCH_QUERY_KEY,
        SCROLL_TOP_KEY,
      ])
      return toSessionViewState(
        stored[SELECTED_TAGS_KEY],
        stored[SEARCH_QUERY_KEY],
        stored[SCROLL_TOP_KEY],
      )
    }

    // 普通网页（npm run dev）里没有 chrome.storage.session，退回 sessionStorage，
    // 至少同一标签页里刷新还能恢复。
    return toSessionViewState(
      parseStoredValue(sessionStorage.getItem(SELECTED_TAGS_KEY)),
      parseStoredValue(sessionStorage.getItem(SEARCH_QUERY_KEY)),
      parseStoredValue(sessionStorage.getItem(SCROLL_TOP_KEY)),
    )
  } catch {
    return { selectedTags: [], searchQuery: '', scrollTop: 0 }
  }
}

async function storeSelection(
  selectedTags: readonly string[],
  searchQuery: string,
): Promise<void> {
  try {
    if (hasChromeSessionStorage()) {
      await chrome.storage.session.set({
        [SELECTED_TAGS_KEY]: [...selectedTags],
        [SEARCH_QUERY_KEY]: searchQuery,
      })
    } else {
      sessionStorage.setItem(
        SELECTED_TAGS_KEY,
        JSON.stringify([...selectedTags]),
      )
      sessionStorage.setItem(SEARCH_QUERY_KEY, JSON.stringify(searchQuery))
    }
  } catch {
    // 记不住会话状态不影响这次使用
  }
}

async function storeScrollTop(scrollTop: number): Promise<void> {
  try {
    if (hasChromeSessionStorage()) {
      await chrome.storage.session.set({ [SCROLL_TOP_KEY]: scrollTop })
    } else {
      sessionStorage.setItem(SCROLL_TOP_KEY, JSON.stringify(scrollTop))
    }
  } catch {
    // 同上
  }
}

export interface SessionViewStateApi {
  /** 首次读取会话状态完成之前为 false；App 要等它再渲染书签列表 */
  ready: boolean
  selectedTags: string[]
  setSelectedTags: Dispatch<SetStateAction<string[]>>
  searchQuery: string
  setSearchQuery: Dispatch<SetStateAction<string>>
  /** 页面加载时用于恢复的滚动位置（只在初始化时读一次） */
  initialScrollTop: number
  /** 记住最新的滚动位置（防抖写入） */
  rememberScrollTop: (scrollTop: number) => void
}

/**
 * 会话级视图状态：选中的标签 + 搜索词 + 书签列表的滚动位置。
 *
 * - 挂载时先从 chrome.storage.session 还原；
 * - 标签 / 搜索词一改就写回；
 * - 滚动位置防抖 150ms 写回，页面隐藏 / 卸载时立即 flush；
 * - 浏览器关闭后 chrome.storage.session 自己就没了，无需手动清理。
 */
export function useSessionViewState(): SessionViewStateApi {
  const [ready, setReady] = useState(false)
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [initialScrollTop, setInitialScrollTop] = useState(0)

  useEffect(() => {
    let cancelled = false
    void readSessionViewState().then((stored) => {
      if (cancelled) return
      setSelectedTags(stored.selectedTags)
      setSearchQuery(stored.searchQuery)
      setInitialScrollTop(stored.scrollTop)
      setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // ready 之前不能写：否则会把还没读完的初始空状态覆盖到已经记住的标签上
  useEffect(() => {
    if (!ready) return
    void storeSelection(selectedTags, searchQuery)
  }, [ready, searchQuery, selectedTags])

  const pendingScrollTop = useRef<number | null>(null)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flushScrollTop = useCallback(() => {
    if (scrollTimer.current !== null) {
      clearTimeout(scrollTimer.current)
      scrollTimer.current = null
    }
    if (pendingScrollTop.current === null) return
    const next = pendingScrollTop.current
    pendingScrollTop.current = null
    void storeScrollTop(next)
  }, [])

  const rememberScrollTop = useCallback(
    (scrollTop: number) => {
      if (!ready) return
      pendingScrollTop.current = Math.max(0, Math.round(scrollTop))
      if (scrollTimer.current !== null) clearTimeout(scrollTimer.current)
      scrollTimer.current = setTimeout(flushScrollTop, SCROLL_SAVE_DELAY_MS)
    },
    [flushScrollTop, ready],
  )

  useEffect(() => {
    if (!ready) return
    const handlePageHide = () => flushScrollTop()
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      flushScrollTop()
    }
  }, [flushScrollTop, ready])

  return {
    ready,
    selectedTags,
    setSelectedTags,
    searchQuery,
    setSearchQuery,
    initialScrollTop,
    rememberScrollTop,
  }
}
