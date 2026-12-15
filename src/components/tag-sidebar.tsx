import { Pencil, Settings, Tag, Trash2 } from 'lucide-react'
import { Fragment, useMemo, type MouseEvent } from 'react'

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import {
  SIDEBAR_COLLAPSE_THRESHOLD,
  SIDEBAR_WIDTH_MIN,
  useSidebarResize,
} from '@/hooks/use-sidebar-resize'
import {
  groupTagsByInitial,
  UNTAGGED_TAG,
  type TagCount,
} from '@/lib/bookmarks'

interface TagSidebarProps {
  total: number
  untaggedCount: number
  tags: TagCount[]
  selectedTags: string[]
  /** 是否在标签上方显示首字母分组 */
  showTagInitials: boolean
  onSelectTag: (tag: string, multi: boolean) => void
  onRenameTag: (tag: string) => void
  onDeleteTag: (tag: string) => void
  onOpenSettings: () => void
}

/** 菜单按钮右侧的计数 */
function Count({ value }: { value: number }) {
  return (
    <span className="ml-auto shrink-0 text-xs text-sidebar-foreground/60 tabular-nums">
      {value}
    </span>
  )
}

interface TagRowProps {
  label: string
  count: number
  active: boolean
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
  onRename?: () => void
  onDelete?: () => void
}

function TagRow({ label, count, active, onClick, onRename, onDelete }: TagRowProps) {
  const button = (
    <SidebarMenuButton
      size="sm"
      isActive={active}
      aria-pressed={active}
      onClick={onClick}
      title={label}
      // 阻止冒泡，避免同时触发别处的右键菜单
      onContextMenu={(event) => event.stopPropagation()}
    >
      <span className="truncate">{label}</span>
      <Count value={count} />
    </SidebarMenuButton>
  )

  if (!onRename && !onDelete) return button

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{button}</ContextMenuTrigger>
      <ContextMenuContent className="w-40">
        <ContextMenuItem onSelect={onRename}>
          <Pencil aria-hidden />
          重命名
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 aria-hidden />
          删除
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

/**
 * 把 shadcn 的 SidebarRail 改造成拖拽调宽度的手柄。
 *
 * SidebarRail 内部的 `{...props}` 是最后展开的，所以传进去的 onClick /
 * aria-label / title 都能覆盖掉它默认的「点击收起侧栏」行为。
 */
function SidebarResizeRail() {
  const { resizeTo, resetWidth } = useSidebarResize()
  const { setOpen } = useSidebar()

  const handlePointerDown = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    event.preventDefault()

    // 侧栏是 position: fixed; left: 0，所以宽度 = 指针的 clientX。
    // 这里记下起点的偏移量，抓取的瞬间不会有跳变。
    const container = event.currentTarget.closest<HTMLElement>(
      '[data-slot="sidebar-container"]',
    )
    if (!container) return

    const startX = event.clientX
    const startWidth = container.getBoundingClientRect().width

    document.documentElement.dataset.sidebarResizing = 'true'

    const stop = () => {
      delete document.documentElement.dataset.sidebarResizing
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }

    const onMove = (moveEvent: PointerEvent) => {
      const rawWidth = startWidth + (moveEvent.clientX - startX)

      // 已经拖到最小宽度还继续往左拉，就顺手把侧栏收起
      if (rawWidth < SIDEBAR_WIDTH_MIN - SIDEBAR_COLLAPSE_THRESHOLD) {
        resizeTo(SIDEBAR_WIDTH_MIN)
        setOpen(false)
        stop()
        return
      }

      resizeTo(rawWidth)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  return (
    <SidebarRail
      className="!cursor-col-resize"
      aria-label="拖动调整标签栏宽度，双击复位"
      title="拖动调整宽度，双击复位"
      // 覆盖掉默认的「点击收起侧栏」，否则拖完松手会顺带把侧栏关掉
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onPointerDown={handlePointerDown}
      onDoubleClick={resetWidth}
    />
  )
}

export function TagSidebar({
  total,
  untaggedCount,
  tags,
  selectedTags,
  showTagInitials,
  onSelectTag,
  onRenameTag,
  onDeleteTag,
  onOpenSettings,
}: TagSidebarProps) {
  /*
   * 关掉「显示字母分组」时就把所有标签并成一个没有 initial 的块，
   * 渲染那段逻辑不用写两份。
   */
  const blocks = useMemo(
    () =>
      showTagInitials
        ? groupTagsByInitial(tags)
        : [{ initial: null as string | null, tags }],
    [tags, showTagInitials],
  )

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="flex h-12 shrink-0 flex-row items-center gap-2 border-b px-3 py-0">
        <Tag className="size-4 text-sidebar-foreground/60" aria-hidden />
        <span className="text-sm font-medium">标签 ({tags.length + 1})</span>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sm font-semibold text-sidebar-foreground">
            书签
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <TagRow
                  label="全部书签"
                  count={total}
                  active={selectedTags.length === 0}
                  onClick={() => onSelectTag('all', false)}
                />
              </SidebarMenuItem>
              <SidebarMenuItem>
                <TagRow
                  label="无标签"
                  count={untaggedCount}
                  active={selectedTags.includes(UNTAGGED_TAG)}
                  onClick={(event) =>
                    onSelectTag(UNTAGGED_TAG, event.ctrlKey || event.metaKey)
                  }
                />
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-sm font-semibold text-sidebar-foreground">
            标签
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {blocks.map((block, index) => (
                <Fragment key={`${block.initial ?? 'all'}-${index}`}>
                  {block.initial && (
                    <SidebarMenuItem>
                      <div className="px-2 pt-1.5 pb-0.5 text-[10px] leading-4 font-semibold tracking-wider text-sidebar-foreground/45 select-none">
                        {block.initial}
                      </div>
                    </SidebarMenuItem>
                  )}
                  {block.tags.map(({ tag, count }) => (
                    <SidebarMenuItem key={tag}>
                      <TagRow
                        label={tag}
                        count={count}
                        active={selectedTags.includes(tag)}
                        onClick={(event) =>
                          onSelectTag(tag, event.ctrlKey || event.metaKey)
                        }
                        onRename={() => onRenameTag(tag)}
                        onDelete={() => onDeleteTag(tag)}
                      />
                    </SidebarMenuItem>
                  ))}
                </Fragment>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* border-t 和顶部 SidebarHeader 的 border-b 对齐，都是满宽的分割线 */}
      <SidebarFooter className="gap-1 border-t">
        <p className="px-2 pt-1 pb-1 text-[11px] leading-relaxed text-sidebar-foreground/60">
          按住 <kbd className="font-sans font-semibold">Ctrl</kbd> /{' '}
          <kbd className="font-sans font-semibold">⌘</kbd> 点击标签可多选
        </p>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="sm"
              onClick={onOpenSettings}
              title="设置"
            >
              <Settings aria-hidden />
              <span className="truncate">设置</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarResizeRail />
    </Sidebar>
  )
}
