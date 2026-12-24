import { BookmarkX } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'

import { BookmarkCard } from '@/components/bookmark-card'
import type { BookmarkItem } from '@/lib/bookmarks'

/** 列间距，要和下面 flex 的 gap-3 对上 */
const COLUMN_GAP = 12
/**
 * 每列至少这么宽。
 * 220 是照着原来容器查询那套断点反推的（内容区 ~320 / ~672 / ~896 时分别是 2 / 3 / 4 列），
 * 注意内容区宽度还要减去滚动条，所以别按视口宽度算。
 */
const MIN_COLUMN_WIDTH = 220

/** 首屏渲染多少个，之后每次再补多少（无限滚动） */
const INITIAL_VISIBLE = 24
const LOAD_MORE_STEP = 24

/** 提前多少像素就开始加载下一批 */
const LOAD_MORE_MARGIN = '400px 0px'

/**
 * 内容区多宽就排几列：只受「每列至少 MIN_COLUMN_WIDTH」约束，不设列数上限。
 * 窗口越宽列数越多；卡片本身永远不会窄于 220px。
 */
function columnCountFor(width: number): number {
  if (width <= 0) return 1
  const count = Math.floor((width + COLUMN_GAP) / (MIN_COLUMN_WIDTH + COLUMN_GAP))
  return Math.max(1, count)
}

interface BookmarkGridProps {
  items: BookmarkItem[]
  tagSuggestions: string[]
  emptyHint: string
  /** 点击书签时在新标签页打开（设置项） */
  openInNewTab: boolean
  /** 是否在卡片上显示所在文件夹路径（设置项） */
  showFolderPath: boolean
  /** 筛选/搜索条件变了就换一个 key，用来把无限滚动重置回第一屏 */
  resetKey: string
  /** 上一次浏览器会话记住的滚动位置（只在首次挂载时恢复） */
  initialScrollTop: number
  /** 滚动时把最新位置交给 App，记到本次浏览器会话的存储里 */
  onScrollTopChange: (scrollTop: number) => void
  onEdit: (bookmark: BookmarkItem) => void
  onDelete: (bookmark: BookmarkItem) => void
  onFilterTag: (tag: string) => void
  onRemoveTag: (bookmark: BookmarkItem, tag: string) => void
  onAddTag: (bookmark: BookmarkItem, tag: string) => void
  /** 批量选择模式：卡片点击变成勾选 */
  selectable: boolean
  selectedIds: ReadonlySet<string>
  onToggleSelect: (bookmark: BookmarkItem) => void
}

export function BookmarkGrid({
  items,
  tagSuggestions,
  emptyHint,
  openInNewTab,
  showFolderPath,
  resetKey,
  initialScrollTop,
  onScrollTopChange,
  onEdit,
  onDelete,
  onFilterTag,
  onRemoveTag,
  onAddTag,
  selectable,
  selectedIds,
  onToggleSelect,
}: BookmarkGridProps) {
  /* ---- 列数：量自己的宽度，跟着容器走（侧栏可拖宽，不能看视口断点） ---- */
  const [wrapper, setWrapper] = useState<HTMLDivElement | null>(null)
  const [columns, setColumns] = useState(1)
  // 量完宽度才能恢复滚动位置：量之前是 1 列，内容很高，滚到的位置换个列数就不对了
  const [columnsReady, setColumnsReady] = useState(false)

  useLayoutEffect(() => {
    if (!wrapper) return
    // 先同步量一次，避免首帧出现「先 1 列再跳成 4 列」的抖动
    setColumns(columnCountFor(wrapper.getBoundingClientRect().width))
    setColumnsReady(true)
    const observer = new ResizeObserver((entries) => {
      setColumns(columnCountFor(entries[0].contentRect.width))
    })
    observer.observe(wrapper)
    return () => observer.disconnect()
  }, [wrapper])

  /* ---- 无限滚动 ---- */
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE)
  /* ---- 会话内恢复滚动位置 ---- */
  const [restoreTarget, setRestoreTarget] = useState(initialScrollTop)

  // 筛选条件变了就回到第一屏（render 期间调整 state，比 effect 少一次渲染）
  const [lastResetKey, setLastResetKey] = useState(resetKey)
  if (lastResetKey !== resetKey) {
    setLastResetKey(resetKey)
    setVisibleCount(INITIAL_VISIBLE)
    // 筛选条件变了，还没恢复完的上次滚动位置就不作数了
    setRestoreTarget(0)
  }

  const hasMore = visibleCount < items.length
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null)

  // 滚动停下来后由 App 防抖写入 chrome.storage.session；这里只负责上报
  useEffect(() => {
    const scroller =
      wrapper?.closest<HTMLElement>('[data-slot="bookmark-scroller"]') ?? null
    if (!scroller) return
    const handleScroll = () => onScrollTopChange(scroller.scrollTop)
    scroller.addEventListener('scroll', handleScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', handleScroll)
  }, [wrapper, onScrollTopChange])

  // 恢复的滚动位置可能比首屏 24 张卡片能滚到的更深：
  // 不够高就继续补下一批，直到能滚到原位置（或者已经加载完）。
  useLayoutEffect(() => {
    if (restoreTarget <= 0 || !wrapper || !columnsReady) return
    const scroller =
      wrapper.closest<HTMLElement>('[data-slot="bookmark-scroller"]')
    if (!scroller) return

    const maxScrollTop = scroller.scrollHeight - scroller.clientHeight
    if (maxScrollTop >= restoreTarget) {
      scroller.scrollTop = restoreTarget
      setRestoreTarget(0)
      return
    }
    if (hasMore) {
      setVisibleCount((count) => Math.min(items.length, count + LOAD_MORE_STEP))
      return
    }
    // 书签变少了，原位置已经滚不到：停在最底部
    scroller.scrollTop = Math.max(0, maxScrollTop)
    setRestoreTarget(0)
  }, [
    columns,
    columnsReady,
    hasMore,
    items.length,
    restoreTarget,
    visibleCount,
    wrapper,
  ])

  useEffect(() => {
    if (!sentinel || !hasMore) return
    // root 显式用滚动容器，而不是 null（视口）——
    // 语义清楚，也不依赖「祖先 overflow 裁剪」那一层推断
    const root = sentinel.closest<HTMLElement>('[data-slot="bookmark-scroller"]')
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => count + LOAD_MORE_STEP)
        }
      },
      { root, rootMargin: LOAD_MORE_MARGIN },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
    // visibleCount 也要进依赖：万一内容不够高、哨兵一直在视口里，
    // 重建 observer 才能立刻再触发一次，不至于停在这儿
  }, [sentinel, hasMore, visibleCount])

  const visibleItems = useMemo(
    () => items.slice(0, visibleCount),
    [items, visibleCount],
  )

  /*
   * 按行流排：第 i 个放进第 i % 列数 列。
   * 这样阅读顺序是「从左到右、再换下一批」，比 CSS 多列那种「先竖着排满一列」更符合直觉。
   * 每个列是个 flex 竖列，卡片高度不一样也能各自贴紧。
   */
  const buckets = useMemo(() => {
    const result: BookmarkItem[][] = Array.from({ length: columns }, () => [])
    visibleItems.forEach((item, index) => {
      result[index % columns].push(item)
    })
    return result
  }, [visibleItems, columns])

  if (items.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-16 text-center text-muted-foreground">
        <BookmarkX className="size-8" aria-hidden />
        <p className="text-sm">{emptyHint}</p>
      </div>
    )
  }

  return (
    <>
      <div ref={setWrapper} className="flex items-start gap-3">
        {buckets.map((bucket, index) => (
          <div key={index} className="flex min-w-0 flex-1 flex-col gap-3">
            {bucket.map((bookmark) => (
              <BookmarkCard
                key={bookmark.id}
                bookmark={bookmark}
                tagSuggestions={tagSuggestions}
                openInNewTab={openInNewTab}
                showFolderPath={showFolderPath}
                onEdit={onEdit}
                onDelete={onDelete}
                onFilterTag={onFilterTag}
                onRemoveTag={onRemoveTag}
                onAddTag={onAddTag}
                selectable={selectable}
                selected={selectedIds.has(bookmark.id)}
                onToggleSelect={onToggleSelect}
              />
            ))}
          </div>
        ))}
      </div>

      {hasMore && <div ref={setSentinel} className="h-px" aria-hidden />}
    </>
  )
}
