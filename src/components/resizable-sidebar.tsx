import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'

import { SidebarProvider } from '@/components/ui/sidebar'
import {
  clampSidebarWidth,
  readStoredSidebarWidth,
  SIDEBAR_WIDTH_DEFAULT,
  SidebarResizeContext,
  storeSidebarWidth,
  type SidebarResizeApi,
} from '@/hooks/use-sidebar-resize'

interface ResizableSidebarProviderProps {
  children: ReactNode
  className?: string
}

/**
 * 在 shadcn 的 SidebarProvider 外面包一层，让它支持拖拽改宽度。
 *
 * 侧栏宽度只由 `--sidebar-width` 这一个 CSS 变量控制，
 * 而 SidebarProvider 的 `style` 是最后展开的（`{...默认值, ...style}`），
 * 所以这里直接传进去就能覆盖，不用改 shadcn 生成的组件。
 *
 * 宽度 state 放在这一层而不是 App：
 * 拖动时只有这个组件和 SidebarProvider 会重渲染，App 传下来的 children
 * 是同一批元素引用，React 会跳过整棵子树（书签卡片网格不会跟着重渲染）。
 */
export function ResizableSidebarProvider({
  children,
  className,
}: ResizableSidebarProviderProps) {
  const [width, setWidth] = useState(readStoredSidebarWidth)

  const api = useMemo<SidebarResizeApi>(
    () => ({
      resizeTo: (next) =>
        setWidth(clampSidebarWidth(next, window.innerWidth)),
      resetWidth: () =>
        setWidth(clampSidebarWidth(SIDEBAR_WIDTH_DEFAULT, window.innerWidth)),
    }),
    [],
  )

  // 防抖后落盘，拖动过程中不会每一像素都写一次 localStorage
  useEffect(() => {
    const timer = setTimeout(() => storeSidebarWidth(width), 200)
    return () => clearTimeout(timer)
  }, [width])

  // 窗口变窄时把宽度重新夹回合法范围
  useEffect(() => {
    const onWindowResize = () =>
      setWidth((current) => clampSidebarWidth(current, window.innerWidth))
    window.addEventListener('resize', onWindowResize)
    return () => window.removeEventListener('resize', onWindowResize)
  }, [])

  return (
    <SidebarResizeContext.Provider value={api}>
      <SidebarProvider
        className={className}
        style={{ '--sidebar-width': `${width}px` } as CSSProperties}
      >
        {children}
      </SidebarProvider>
    </SidebarResizeContext.Provider>
  )
}
