# 我的书签

接管 Chrome 新标签页的书签管理器：把书签标题里的 `#标签` 当作标签，
用左侧标签栏筛选，右侧用瀑布流卡片展示。

技术栈：**React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + Vite**。

> 2.0 是对 1.0（零构建的原生 JS 版）的重写，功能等价。
> 1.0 的源码不在本仓库里，归档在 `../chrome-tag-bookmark-v1-archive/`
> —— 那个目录自带 `manifest.json` 和 `img/`，可以独立作为扩展加载。

## 怎么加载

```bash
npm install
npm run build      # 产物在 dist/
```

然后打开 `chrome://extensions` → 打开「开发者模式」→「加载已解压的扩展程序」→ 选择
**`dist/`** 目录。

> ⚠️ 它声明了 `chrome_url_overrides.newtab`，会顶掉新标签页。
> 想回到 1.0，把这里的扩展移除，再去加载归档目录即可。

`manifest.json` 和 `img/` 在项目根目录，构建时由 `vite.config.ts` 里的
`chromeExtensionAssets` 插件复制进 `dist/` —— 只需要维护根目录那一份清单。

## 开发

```bash
npm run dev        # 普通网页里跑，没有 chrome.bookmarks API（页面会提示），
                   # 适合调 UI 和样式
npm run build      # tsc 类型检查 + 打包
npm run lint       # oxlint
```

改了代码后要重新 `npm run build`，再在 `chrome://extensions` 点一下刷新。

## 目录结构

```
.
├── index.html                 新标签页入口（Vite 的 HTML entry）
├── vite.config.ts             别名 @/*、Tailwind 插件、manifest/img 复制插件
├── components.json            shadcn/ui 配置（style: radix-nova，baseColor: neutral）
└── src/
    ├── main.tsx               挂载点
    ├── index.css              Tailwind + shadcn 主题变量（浅色/深色）
    ├── App.tsx                状态编排：SidebarProvider、筛选、搜索、对话框
    ├── lib/
    │   ├── bookmarks.ts       标签解析/拼接、书签树展开、过滤、chrome API 封装
    │   └── theme-options.ts   主题选项的图标和文案
    ├── hooks/
    │   ├── use-bookmarks.ts   读取 + 订阅 chrome.bookmarks 变更 + 所有写操作
    │   ├── use-theme.ts       主题偏好（浅色 / 深色 / 跟随系统，localStorage + .dark class）
    │   ├── use-settings.ts    设置项（localStorage：bookmark-settings）
    │   ├── use-sidebar-resize.ts  侧栏宽度上下限 / localStorage / resize context
    │   ├── use-session-view-state.ts  会话内记住标签筛选 / 滚动位置（chrome.storage.session）
    │   └── use-mobile.ts      shadcn Sidebar 用的窄屏检测
    └── components/
        ├── resizable-sidebar.tsx  包在 SidebarProvider 外面，注入 --sidebar-width
        ├── app-header.tsx         侧栏开关 / 当前标题 / 书签数量 / 随机排序 / 搜索框
        ├── theme-selector.tsx     浅色 / 深色 / 跟随系统三选一
        ├── tag-sidebar.tsx        左侧标签栏（shadcn Sidebar + 右键菜单 + 拖拽手柄）
        ├── bookmark-grid.tsx      瀑布流 + 无限滚动 + 空状态
        ├── bookmark-card.tsx      单张书签卡片
        ├── bulk-selection-bar.tsx 批量选择工具栏（全选 / 添加标签 / 退出）
        ├── bulk-tag-dialog.tsx    批量添加标签对话框
        ├── tag-input.tsx          「+标签」（平时是 + 图标，点了才展开输入框）
        ├── edit-bookmark-dialog.tsx  编辑书签名称与网址（Dialog）
        ├── rename-tag-dialog.tsx     重命名标签（Dialog）
        ├── delete-tag-dialog.tsx     删除标签确认（AlertDialog）
        ├── settings-dialog.tsx       设置页（Dialog + 主题三选一 + Switch）
        └── ui/                    shadcn 生成的组件，一般不要手改
```

`src/components/ui/` 下基本都是 `npx shadcn add` 生成的原样代码，**四处例外**：

- `sonner.tsx` —— 官方版本用 `next-themes` 读主题，这里改成显式传 `theme` prop，
  因为扩展里的主题由 `use-theme.ts` 自己管。
- `sidebar.tsx` —— 官方版本在切换展开/收起时会写 `document.cookie` 记住状态。
  `chrome-extension://` 页面不一定允许写 cookie，所以包了一层 `try/catch`。
- `command.tsx` / `context-menu.tsx` —— 把所有 `cursor-default` 改成了 `cursor-pointer`，
  让可点的菜单项也显示手指光标。

## 光标

Tailwind v4 的 preflight 不再给 `button` 设 `cursor: pointer`（浏览器默认是箭头），
所以 `index.css` 的 base 层里补了这条：

```css
@layer base {
  button:not(:disabled),
  [role="button"]:not([aria-disabled="true"]) {
    cursor: pointer;
  }
}
```

写在 base 层是故意的 —— 它比 `@layer utilities` 优先级低，所以工具类依然能覆盖它
（侧栏拖拽手柄要的就是 `cursor-col-resize`）。


## 标签约定（和旧版一致）

标题里的 `#标签` 就是标签，写回浏览器时也是写进书签标题。

```
"Google #搜索 #工具"   →  cleanTitle: "Google"，tags: ["搜索", "工具"]
```

- 支持紧贴书写：`#a#b` 解析成两个标签
- 多选标签取**交集**：按住 `Ctrl`（macOS 是 `⌘`）点标签
- 「无标签」是虚拟筛选，不是真标签
- 标签排序：**数字 → 中英文混排（中文按拼音、英文按字母）**，见下

### 标签排序

中文按拼音、英文按字母，**两者混在一起排**（不是先中文后英文）：

```
2024总结  安全  api  API  apple  笔记  笔记2  笔记10  笔记软件  编辑器  播客  部署  测试  产品  重庆  ...
...  银行  音乐  音乐剧  英语  娱乐  阅读  阅读器  运维  Zebra  终端  重构  中文  字体
```

做法是给每个标签算一个「罗马化排序键」，再统一比这个键：

| 标签 | 排序键 |
|---|---|
| `开发` | `kai fa` |
| `笔记2` | `bi ji 2` |
| `apple` | `apple` |
| `vue3开发` | `vue3 kai fa` |

```ts
function tagSortKey(tag: string): string {
  const chars = [...tag]
  const syllables = pinyin(tag, { toneType: 'none', type: 'array' })
  // 汉字换成拼音音节、非汉字原样保留，用空格拼起来
}

const tagCollator = new Intl.Collator('en', { numeric: true })
```

两个容易踩的点：

1. **汉字音节之间要插空格。** 不插的话「娱乐」(yule) 会比「阅读」(yuedu) 大
   （第 3 个字符 `l` > `e`），但按字比拼音应该是 `yu` < `yue`，也就是「娱乐」在前。
   空格比所有字母数字都小，插进去就等价于按字比较。
2. **非汉字字符要攒在一起**，不能一个个拆开。否则 `2024` 会变成 `2 0 2 4`，
   `numeric` 的自然序就失效了（`1 0` 会排到 `2` 前面）。

`numeric: true` 让「笔记2」排在「笔记10」前面。

#### 首字母分组

侧栏里每个首字母分组顶上有个小标题，方便定位：

```
#   2024总结
A   AI  api  apple
B   笔记  播客  部署
C   参考  产品  重庆
G   工具
...
Z   Zebra  中文
```

- 中文取拼音首字母（参考 → C），英文取首字母（AI → A），数字/符号归到 `#`
- 样式：`text-[10px]` + `font-semibold` + 45% 透明 + `tracking-wider`，整行 24px 高，不抢眼
- 分组是按**连续段**切的（`groupTagsByInitial`），不是按首字母归并 ——
  极少数汉字 pinyin-pro 转不出来会原样保留、排到所有字母后面去，归到 `#` 但和前面的 `#`
  不挨着；按连续段切能保证每个分组视觉上永远是一坨
- 首字母直接复用排序时算好的排序键（`countTags` 返回的 `initial` 字段），
  不会为了分组再跑一遍拼音转换

#### 为什么用 pinyin-pro

先把汉字的读音解析出来，才谈得上跟英文混排。试过 `tiny-pinyin`（
只有 8KB 字典）——它是逐字查表、不分词，**29 个常用多音字词里错了 11 个**
（娱乐→yulao、重庆→zhongqing、银行→yinxing），直接带偏排序。
`pinyin-pro` 是同类里最准的，同样的测试集只错 1 个（「重构」→ zhonggou，
因为它的词库里没有「重构」这个词，走了「重」的默认读音）。

代价是体积：

| | 之前 | 现在 |
|---|---|---|
| JS raw | 454 kB | 742 kB |
| JS gzip | 142 kB | 286 kB |

不过**扩展的资源是从本地磁盘读的，不走网络**，gzip 数字不代表传输耗时。
实测 67 个标签时，从脚本执行到侧栏渲染完成 **71.8 ms** —— 可以接受。

如果哪天觉得 742 kB 太胖，退路是：只用 `Intl.Collator('zh-Hans-CN')`
（中文拼音没问题、英文排在中文后面不混排），或者自己截取一份
3500 常用字的拼音表（约 30 kB raw）。

## 交互速查

| 想干什么 | 怎么做 |
|---|---|
| 打开书签 | 点卡片任意空白处，或点卡片标题 |
| 查看书签所在文件夹 | 看卡片网址下方的文件夹路径；最多显示两行，悬停可看完整路径 |
| 按标签筛选 | 点左侧标签；按住 `Ctrl` / `⌘` 可多选（取交集）；再次点击已选中的标签可取消选择；顶栏标题旁的 × 可一键清除筛选 |
| 随机排序当前书签 | 点顶栏的随机排序图标（`Shuffle`）；切换标签或搜索词后恢复原有顺序 |
| 拖动选择多个书签 | 进入批量选择模式后，按住鼠标左键拖过卡片（从已选书签开始拖则取消选中） |
| 从卡片上筛选标签 | 点卡片上的标签丸 |
| **删掉某个书签上的标签** | **右键点那个标签丸** → 「删除标签」 |
| 给书签加标签 | 点卡片上的 `+` 图标 → 输入框 ← 建议列表 → Enter / 点建议项 |
| **批量加标签** | 右键点书签 →「批量选择」→ 点卡片勾选 → 工具栏「添加标签」→ 多选已有标签 / 输入新标签 →「添加标签」 |
| 编辑书签（名称 / 网址） | 右键点卡片 → 「编辑书签」 |
| 重命名 / 删除整个标签 | 右键点左侧标签栏里的标签 |
| 复制网址 | 右键点卡片 → 「复制网址」 |
| 在新标签页打开 | 右键点卡片 → 「新标签页打开」（无视设置项） |
| **删除书签** | **右键点卡片 → 「删除书签」**，确认后从浏览器里彻底删除 |
| 收起 / 展开标签栏 | 左上角的侧栏图标（`SidebarTrigger`） |
| 打开设置 | 侧栏左下角的「设置」（齿轮图标） |
| **调整标签栏宽度** | **拖动侧栏右边缘的竖条**（`SidebarRail`） |
| 宽度复位 | **双击**那条竖条，回到 13rem |
| 收起标签栏 | 拖到最窄后再往左拉一把（超过 48px），或者点左上角的开关 |
| 接着上次的筛选或搜索继续看 | 新开标签页 / 刷新会恢复上次选中的标签、搜索词和滚动位置；重启浏览器就重置 |

## 批量选择与添加标签

在任意书签上右键，选「批量选择」（带 `ListChecks` 图标）进入批量选择模式，
当前那条书签会自动勾选（工具栏显示「已选 1 个书签」）。
进入后顶栏下面出现工具栏，每张卡片右上角出现勾选框：

1. 点卡片可勾选 / 取消（焦点在卡片上时 `Space` / `Enter` 也行）。**按住鼠标左键拖过其他卡片**
   可以连续选中（从已选中的卡片开始拖则连续取消选中）。「全选 N 个」选的是
   **当前筛选 / 搜索结果的全部 N 个**（包括无限滚动还没渲染出来的），全选后按钮变成「取消全选」。
2. 点「添加标签」打开对话框：可点多个已有标签（再点一次取消 —— 输入框和标签列表都不变），
   也可输入新标签。选中的标签显示在「已选」区，最后点「添加标签」提交。
3. 每个书签只补上自己缺的标签（已有某个标签的自动跳过），标题追加对应的 `#标签`。
   成功后退出批量选择并 toast 结果（成功数 + 跳过数）。
4. 「退出批量选择」或 `Esc` 退出并清空已选；改搜索词 / 点标签筛选 / 清筛选会**清空已选，但留在批量选择模式**。

批量选择模式中，右键菜单不再显示「批量选择」入口。

几个实现上的注意点：

- 批量选择模式下卡片内容整体 `inert` + `pointer-events-none`，外层 `div` 变成 `role="checkbox"`。
  这样点卡片只切换勾选，不会同时触发书签跳转，也点不到标签丸 / `+` 输入框。
- 「全选」用的是 `filtered`（全部匹配项），不是 `visibleItems`（只渲染了前 24 张）。
- 写回走 `use-bookmarks.ts` 的 `addTagToBookmarks`：入参是标签数组，先给每个书签算出它缺的标签，
  只对缺至少一个的书签 `update`；`Promise.allSettled` 并行，全部结束后只 `reload()` 一次。
  返回 `{ updated, skipped, added }`：标题改过的书签数 / 一个都不缺的书签数 / 实际新增的标签次数。
  个别失败时抛出失败数，对话框保持打开可重试；重试时已经加成功的会被跳过。
- 筛选条件变化沿用瀑布流那个 `filterKey` 判断，顺手 `setSelectedIds(new Set())`，
  避免选到看不见的书签。
- 对话框里点已有标签是「切换选中」，不往输入框里填字，所以不会把列表过滤得只剩一个；
  输入框只负责过滤 / 输入新标签。一次可以选多个标签提交；标签里不能有空白或 `#`，
  否则写进标题后会被解析截断。输入框里只是部分匹配的过滤词不会被当成新标签提交 ——
  要新建就点「添加新标签「xxx」」按钮（或输入完整的新标签后按 Enter）。

## 会话内记住标签筛选、搜索词和滚动位置

在同一次 Chrome 运行期间，新开标签页 / 刷新会恢复上次选中的标签、搜索词和书签列表的滚动位置；
**关掉浏览器重新打开就回到「全部书签」、搜索框为空、滚动到顶**。

用的是 `chrome.storage.session`（manifest 里加了 `storage` 权限）：

| 键 | 内容 |
|---|---|
| `bookmark-session-selected-tags` | `selectedTags` 的完整数组（含「无标签」哨兵） |
| `bookmark-session-search-query` | `searchQuery` 原样字符串（非空时按全局搜索，标签选择为空） |
| `bookmark-session-scroll-top` | `[data-slot="bookmark-scroller"]` 的 `scrollTop` |

`use-session-view-state.ts` 负责读 / 写；`BookmarkGrid` 负责恢复滚动：

- 初始要等会话状态也读完才渲染列表（`bookmarksLoading || !sessionViewReady`），
  否则会先闪一下「全部书签」。
- 标签 / 搜索词变化立刻写；滚动位置停止 150ms 后写，`pagehide` 时再 flush 一次。
  页面加载时只读一次，不做跨标签页的实时同步。
- 搜索是全局的：恢复非空搜索词时选中的标签一定为空；只剩空白的搜索词不算搜索。
- 恢复滚动位置要等列数测完（`columnsReady`）。首屏只渲染 24 张，可能滚不到上次的位置：
  在 `useLayoutEffect` 里比较 `scrollHeight - clientHeight`，不够就再 `+24` 张，
  直到够高 / 加载完，再把 `scrollTop` 设回去。列数没量完就恢复，会在 1 列排版下算错高度。
- 重启浏览器后 `chrome.storage.session` 自动没了，不用自己清理。
  普通网页（`npm run dev`）里没有这个 API，退回 `sessionStorage`，只保证当前标签页刷新能恢复。

## 主题

「浅色 / 深色 / 跟随系统」三选一放在侧栏左下角的「设置」对话框顶部。

- 偏好单独保存在 `localStorage.bookmark-theme`：`'light' | 'dark' | 'system'`，没存过默认 `'system'`。
- 选择「跟随系统」时，通过 `matchMedia('(prefers-color-scheme: dark)')` 解析实际颜色，
  切换 `.dark` class 和 `color-scheme`，并订阅 `change` 事件；系统主题变化时页面会实时跟着切换，
  不需要刷新，也不改写用户偏好。
- `useTheme()` 返回 `theme`（用户偏好，用来标记选中项）、`resolvedTheme`（实际 `light` / `dark`，
  用来切换样式和传给 Sonner）和 `setTheme`。
- 旧版本已经存下的 `'light'` / `'dark'` 会继续按显式模式使用；新安装默认跟随系统。

## 设置

入口在侧栏左下角（齿轮图标），弹一个 `Dialog`。最上面是主题三选一，下面三个开关：

| 设置项 | 默认 | 作用 |
|---|---|---|
| 在新标签页打开书签 | 关 | 关掉就在当前标签页打开 |
| 侧边栏显示字母分组 | 开 | 标签上方的 A / B / C 首字母小标题 |
| 卡片显示文件夹路径 | 开 | 在书签网址下方显示所在的文件夹完整路径 |

存在 `localStorage` 的 `bookmark-settings` 里，键名和 `bookmark-theme`、`bookmark-sidebar-width` 并列。

`use-settings.ts` 里读取时只取**认识且类型对得上**的字段：

```ts
const result = { ...DEFAULT_SETTINGS }
for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
  if (typeof record[key] === 'boolean') result[key] = record[key]
}
```

这样以后增删设置项、或者 localStorage 里存着旧版本的数据，都不会炸。
JSON 解析失败也直接回落到默认值。

### 设置是怎么生效的

**在新标签页打开** —— 卡片同时有两条触发路径，都得顾到：

- 标题是个真 `<a>`：跟着设置加 `target="_blank" rel="noreferrer"`
- 点卡片空白处走 `handleCardClick`：从 `window.location.assign(url)` 换成
  `window.open(url, '_blank', 'noopener,noreferrer')`

（点标题时 `handleCardClick` 会在 `closest('a')` 那里提前 return，
所以不会两个一起触发开两个标签页。）

**字母分组** —— `TagSidebar` 里把渲染数据统一成 `blocks`：

```ts
const blocks = showTagInitials
  ? groupTagsByInitial(tags)
  : [{ initial: null, tags }]
```

关掉时就是「一个没有 initial 的块」，渲染那段逻辑不用写两份。

**文件夹路径** —— `App` 把 `settings.showFolderPath` 逐层传给 `BookmarkGrid` 和
`BookmarkCard`，关掉时卡片不再渲染网址下方的路径行；文件夹路径数据仍照常从书签树派生。

**随机排序** —— 顶栏的「随机排序」按钮调用 `App` 的 `handleShuffle`：把当前 `filtered`
里的书签 id 用 `shuffleList` 洗一次，存进 `shuffledIds` state；`orderedFiltered` 再按这个
id 顺序排出当前显示列表。`filterKey`（标签 / 搜索条件）一变就清空 `shuffledIds`，
回到浏览器书签树的原有顺序。

## 瀑布流 + 无限滚动

右侧书签用**瀑布流**排，卡片高度不一样也能贴紧，不留大块空白。
标题和网址都是**完整展示**的（没有 `line-clamp` / `truncate`），所以高度差异很大 ——
这正是要用瀑布流的原因。

书签默认按 `chrome.bookmarks.getTree()` 展开的原有顺序展示。顶栏的「随机排序」按钮会把
**当前筛选 / 搜索结果**用 Fisher–Yates 洗一次牌（只在 `App` 的 state 里记住这次的 id 顺序，
不写 localStorage）：切换标签、修改搜索词或清除筛选后回到原有顺序，再点一次按钮可以重新随机。
侧边栏的标签顺序不受影响。

网址下方还会展示书签所在文件夹的完整路径（例如 `书签栏 / 开发 / 前端`），
包含顶层书签文件夹、跳过最外层的合成根节点，空标题文件夹显示为 `（未命名文件夹）`。
路径最多显示两行，悬停查看全文；它由书签树实时派生，文件夹重命名或移动后会自动更新。

### 按行流，不是按列流

最早的实现用的是 CSS 多列（`columns-*`），但那玩意儿是**按列流**的：先把第一列从上到下
填满，再填第二列。看的时候得竖着读，反直觉。

现在改成「把第 i 个书签放进第 `i % 列数` 列」，每个列是一个 flex 竖列：

```
书签0  书签1  书签2  书签3
书签4  书签5  书签6  书签7
书签8  书签9 ...
```

阅读顺序变成「从左到右、再换下一批」。代价是 DOM 顺序变成了按列排的
（DOM 里先出现第一列的所有卡片），Tab 顺序跟着列走 —— 换来的是视觉顺序符合直觉。

### 列数跟着容器宽度走

侧栏宽度可拖，所以**不能**用视口断点。这里用 `ResizeObserver` 量卡片区自己的宽度：

```ts
columnCountFor(width) = max(1, floor((width + 12) / (220 + 12)))
```

只有「每列至少 220px」这一个约束，**不设列数上限** —— 窗口越宽列数越多。
`MIN_COLUMN_WIDTH = 220` 是照着原来那套容器查询断点反推的，实测：

| 视口 | 卡片区 | 列数 |
|---|---|---|
| 1280 | 1017px | 4 |
| 1000 | 737px | 3 |
| 820 | 557px | 2 |
| 1280 + 侧栏拖到 400px | 825px | 3 |
| 1920 | 1672px | 7 |

> 注意卡片区宽度 = 内容区宽度 − 左右 padding(40) − **滚动条(~15，只有内容超出高度时才出现)**。
> 按内容区宽度算会差一档，我一开始就是这么算错的（1000px 视口算出了 2 列）。

`useLayoutEffect` 里先同步量一次再挂 `ResizeObserver`，避免首帧「先 1 列再跳成 4 列」。

### 无限滚动

首屏只渲染 24 张，滚到底自动再补 24 张：

```ts
useEffect(() => {
  if (!sentinel || !hasMore) return
  const root = sentinel.closest('[data-slot="bookmark-scroller"]')  // 显式用滚动容器
  const observer = new IntersectionObserver(cb, { root, rootMargin: '400px 0px' })
  observer.observe(sentinel)
  return () => observer.disconnect()
}, [sentinel, hasMore, visibleCount])
```

几个细节：

- `root` 显式传滚动容器而不是 `null`（视口），语义清楚，也不依赖祖先 overflow 裁剪的推断
- 哨兵只有 1px 高（`h-px`），且 `hasMore` 为 false 时干脆不渲染
- **`visibleCount` 要进依赖**：万一内容不够高、哨兵一直在视口里，
  重建 observer 才能立刻再触发一次，否则会停在那儿不动
- 筛选/搜索条件变化时把 `visibleCount` 重置回 24 —— 这个「prop 变了就调整 state」
  用 render 期间比较 key 的写法，比 `useEffect` 少一次渲染
- 追加的卡片按 `i % 列数` 落列，所以**已渲染的卡片不会换列**，不会跳

长文本的换行：标题用 `break-words`，网址用 `break-all`
（URL 里没有空格，不用 `break-all` 就会横向溢出卡片）。

## 布局

```
┌─ ResizableSidebarProvider ───────────────────────────────┐
│ ┌─ Sidebar ─┐ ┌─ SidebarInset (<main>) ────────────────┐ │
│ │ Header 48px│ │ AppHeader: 开关 标题 计数 随机 搜索   │ │
│ │ 书签分组  │ │ ────────────────────────────────────   │ │
│ │ 标签分组  │ │ 瀑布流卡片（这里滚动，滚到底再加载）   │ │
│ │ Footer    │ │                                        │ │
│ └─────────┬─┘ └────────────────────────────────────────┘ │
│           └── 拖这条边改宽度                               │
└──────────────────────────────────────────────────────────┘
```

- 左侧用 shadcn 的 `Sidebar`（`collapsible="offcanvas"`），收起时整条滑出屏幕、
  内容区占满整宽。窄屏（< 768px）会自动切成 `Sheet` 抽屉。
- 配色走 `--sidebar-*` 那套变量，深浅色都在 `index.css` 里定义好了。
- 侧栏和内容区的顶部都是 **48px**（`h-12`），两栏的分隔线才能对齐。
- 原来的内容区标题行（「全部书签」、书签数量）并进了 `AppHeader`，
  内容区从顶栏下面直接开始，书签区域多出一行高度。
- 侧栏每行高度 `28px`、字号 `12px`（`SidebarMenuButton size="sm"`），
  标签和右侧计数同字号，全栏统一。

### 侧栏宽度是怎么调的

`SidebarProvider` 的 `style` 是最后展开的（`{...默认值, ...style}`），而整个侧栏的宽度
只由 `--sidebar-width` 一个 CSS 变量控制，所以直接覆盖就行，**不用改 shadcn 生成的组件**：

```tsx
<SidebarProvider style={{ '--sidebar-width': `${width}px` }}>
```

`ResizableSidebarProvider` 负责持有宽度 state。**宽度 state 故意放在这一层而不是 App**：
拖动时只有这个组件和 `SidebarProvider` 重渲染，App 传下来的 children 是同一批元素引用，
React 会跳过整棵子树 —— 书签卡片网格不会跟着重渲染。

拖拽手柄直接复用 `SidebarRail`：它内部的 `{...props}` 是最后展开的，所以传进去的
`onClick` / `aria-label` 能覆盖掉默认的「点击收起侧栏」（不覆盖的话，拖完松手会顺带把侧栏关掉）。

范围：默认 `208px`（13rem），可拖到 `144px`（9rem）~ `min(448px, 45% 视口宽)`，
窗口变窄时会重新夹取。宽度存在 `localStorage` 的 `bookmark-sidebar-width`，防抖 200ms 后写入。

**拖到最窄后再往左拉一把就收起**：指针宽度掉到 `144 - 48 = 96px` 以下时
（`SIDEBAR_WIDTH_MIN - SIDEBAR_COLLAPSE_THRESHOLD`），宽度夹回最小值并调用
`setOpen(false)`。因为 `SidebarResizeRail` 在 `<Sidebar>` 内部，可以直接用
`useSidebar()` 拿到 `setOpen`。

拖动时会在 `<html>` 上挂 `data-sidebar-resizing`，`index.css` 里用它做两件事：
关掉 `Sidebar` 自带的 200ms 宽度过渡（不然拖起来明显滞后）、锁定 `col-resize` 光标并禁止选中文本。

## 相对旧版的行为变化

功能上是 1:1 重写，下面几处是有意改的：

| 项目 | 1.0 | 2.0 |
|---|---|---|
| 编辑书签 | `openEditModal()` 定义了但**从来没有被调用**，功能实际不可达 | 卡片右键菜单 → 「编辑书签」 |
| 删除标签 | 卡片上有个 `×` 小按钮，容易误触 | 去掉 `×`，改成右键标签丸 → 「删除标签」 |
| 加标签 | 输入框常驻在卡片上 | 平时只显示 `+` 图标，点了才展开 |
| 批量加标签 | 没有 | 2.0 新增：批量选择 → 添加标签；对话框里可多选已有标签 / 输入新标签，已有某标签的自动跳过 |
| 打开书签 | 只有标题那一小段能点 | 整张卡片都能点（标签、输入框除外） |
| 分页 | 每页 12 个 + 分页条 | 取消分页，一次性渲染 |
| 顶部标题 | 有「📌 我的书签」名称和图标 | 去掉了，只留侧栏开关 / 搜索 |
| 左侧标签栏 | 手写 `<aside>` + `<ul>` + `<li>` | shadcn `Sidebar`，可折叠、可拖宽，窄屏变抽屉 |
| 标签的 `#` 前缀 | 侧栏和卡片标签丸上都带 `#` | 界面里全部去掉（存储格式不变，标题里仍然是 `#标签`） |
| 侧栏字号 | — | 每行 `12px`、行高 `28px`，标签和计数同字号 |
| 侧栏分组标题 | `text-xs` / 半透明，和标签行差不多 | `text-sm` + `font-semibold` + 满色，和标签行拉开层次 |
| 侧栏底部提示 | 和标签面板同底色，没有分隔 | 加了一条满宽 `border-t`，和顶部 `SidebarHeader` 的 `border-b` 对称 |
| 光标 | 按钮是默认箭头 | 所有可点的按钮 / 菜单项都是手指；侧栏手柄是 `col-resize` |
| 侧栏选中态 | `--sidebar-accent` 仅比背景深 2%，几乎看不出 | 拉大一档，`oklch(0.92)` / 深色 `oklch(0.34)` |
| 卡片标题 hover | 有下划线 | 去掉了 |
| 卡片点击态 | 无 | 按下时轻微缩放 + 变底色 + 阴影收紧；按到卡片里的按钮 / 输入框时不触发 |
| 删除/重命名标签 | 浏览器原生 `confirm()` / `prompt()` | `AlertDialog` / `Dialog` |
| 错误提示 | 浏览器原生 `alert()` | 右下角 toast（sonner） |
| 标签输入建议 | 原生 `<datalist>` | `Popover` + 平铺标签块（换行、无滚动条） |
| 搜索词带首尾空格 | 用没 trim 的字符串匹配，**永远搜不到东西** | 已 trim |
| 搜索范围 | 叠加在标签筛选之上，只搜当前标签里的书签 | **全局搜索**，不受当前选中标签限制 |
| 卡片右键 | 只显示网址 | 按顺序：「新标签页打开」+「复制网址」+「批量选择」+「编辑书签」+「删除书签」（不再显示网址） |
| 书签排版 | 网格，每页 12 个 + 分页 | 瀑布流（按行流），无限滚动每批 24 个 |
| 标题 / 网址 | 标题截断 2 行、网址用 `truncate` 省略 | 全部完整展示，长网址自己换行 |
| 所在文件夹 | 不显示 | 网址下方显示完整路径，最多两行，悬停看全文 |
| 书签标题为空（只有标签） | 卡片标题显示空白 | 显示「（无标题）」 |
| `chrome.bookmarks` 事件 | 每次变更整棵重载，无防抖 | 订阅 5 个事件，80ms 防抖后重载 |
| XSS 防护 | 手写 `escapeHtml` + `innerHTML` 拼接 | React 自动转义 |

### 关于「整张卡片可点击」的一个坑

右键菜单和下拉弹层都被 portal 到了 `<body>`，但在 **React 树**里它们仍然挂在卡片下面，
所以点菜单项时点击事件照样会冒泡到卡片的 `onClick` —— 光靠
`target.closest('button, a, input')` 拦不住（菜单项是 `div[role="menuitem"]`），
会导致点「删除标签」的同时把书签打开了。

`bookmark-card.tsx` 里用 DOM 包含关系解决：

```ts
if (!event.currentTarget.contains(target)) return
```

portaled 的节点在 DOM 上不属于卡片，因此会被排除掉。改这块代码时别把这行删了。

## 已知事项

- 取消分页后所有书签会一次性渲染。几十上百个没问题，如果书签有**上千条**，
  首次渲染会明显变慢 —— 那时候再考虑上虚拟滚动（`@tanstack/react-virtual`）。
- 侧栏拖宽只对桌面端生效。窄屏（< 768px）下 `Sidebar` 走的是 `Sheet` 分支，
  宽度被写死成 `18rem`（`SIDEBAR_WIDTH_MOBILE`），不会跟随拖拽设置。
- 拖拽手柄没有做键盘调整（按需求跳过），所以 `SidebarRail` 保留了 `tabIndex={-1}`，
  键盘用户请用左上角的 `SidebarTrigger` 折叠/展开。
- 手柄光标原本是 shadcn 自带的 `w-resize`（向左单箭头）。现在用 `!cursor-col-resize`
  覆盖成了双向箭头 —— 必须加 `!`，因为 `in-data-[side=left]:cursor-w-resize`
  那条规则的优先级和普通工具类一样，靠顺序定胜负不可靠。
- `next-themes` 还在 `package.json` 里，但已无代码引用 —— 它是 shadcn 的 `sonner`
  组件声明的依赖，重新执行 `npx shadcn add sonner --overwrite` 会把它装回来。
- `oxlint` 还剩 7 条 warning，全都在 shadcn 生成的代码或合理的 external-sync 用法里：
  `button.tsx` / `badge.tsx` / `sidebar.tsx`（导出常量或 hook 会影响 Fast Refresh）、
  `use-mobile.ts`（effect 里读 matchMedia）、`use-bookmarks.ts`（effect 里读 chrome API）、
  `bookmark-grid.tsx`（量容器宽度 / 按列数恢复滚动位置时同步 layout state）——
  这正是「和外部系统同步」的正当用法。
- 书签图标（favicon）没有做，和旧版一致（避免给新标签页引入外部网络请求）。

## 测这类东西的一个坑

用 headless Chrome + `--virtual-time-budget` 跑自动化验证时，
**`IntersectionObserver` 和 `ResizeObserver` 的回调都不会派发**，`scroll` 事件也不派发
（它们都挂在渲染帧上，而虚拟时间不产生帧）。

所以测无限滚动 / 列数自适应时，是在 `stub.js` 里把这两个 API 换成可控的假实现，
再由测试脚本手动 `__ioFlush()` / `__roFlush()` 触发回调 —— 能验证「回调有没有挂上、
挂的目标对不对、回调里的逻辑对不对」，但**验证不了「真实浏览器在什么时机触发」**。
后者只能靠真机点一遍确认。
