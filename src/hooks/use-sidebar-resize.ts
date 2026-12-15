import { createContext, useContext } from 'react'

/** 侧栏默认宽度（13rem） */
export const SIDEBAR_WIDTH_DEFAULT = 208

/** 拖拽的下限 / 上限（px），上限还会被视口宽度进一步限制 */
export const SIDEBAR_WIDTH_MIN = 144
export const SIDEBAR_WIDTH_MAX = 448

/**
 * 拖到比最小宽度还窄这么多，就触发收起侧栏。
 * 也就是宽度 < 144 - 48 = 96px 时收起。
 */
export const SIDEBAR_COLLAPSE_THRESHOLD = 48

/** 宽度最多占视口宽度的比例，防止把内容区挤没 */
const VIEWPORT_RATIO = 0.45

const STORAGE_KEY = 'bookmark-sidebar-width'

/** 把宽度夹到合法范围内 */
export function clampSidebarWidth(width: number, viewportWidth: number): number {
  const viewportCap = Math.round(viewportWidth * VIEWPORT_RATIO)
  const max = Math.max(
    SIDEBAR_WIDTH_MIN,
    Math.min(SIDEBAR_WIDTH_MAX, viewportCap),
  )
  return Math.round(Math.min(Math.max(width, SIDEBAR_WIDTH_MIN), max))
}

/** 从 localStorage 读上次的宽度，读不到就用默认值 */
export function readStoredSidebarWidth(): number {
  const raw = localStorage.getItem(STORAGE_KEY)
  const parsed = raw === null ? Number.NaN : Number(raw)
  return Number.isFinite(parsed)
    ? clampSidebarWidth(parsed, window.innerWidth)
    : clampSidebarWidth(SIDEBAR_WIDTH_DEFAULT, window.innerWidth)
}

export function storeSidebarWidth(width: number): void {
  localStorage.setItem(STORAGE_KEY, String(width))
}

export interface SidebarResizeApi {
  /** 把侧栏宽度设成指定值（会自动夹到合法范围） */
  resizeTo: (width: number) => void
  /** 复位到默认宽度 */
  resetWidth: () => void
}

export const SidebarResizeContext = createContext<SidebarResizeApi | null>(null)

export function useSidebarResize(): SidebarResizeApi {
  const context = useContext(SidebarResizeContext)
  if (!context) {
    throw new Error('useSidebarResize 必须在 <ResizableSidebarProvider> 里使用')
  }
  return context
}
