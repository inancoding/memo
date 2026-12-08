<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { darkTheme } from 'naive-ui'
import type { GlobalThemeOverrides } from 'naive-ui'
import { getCurrentWindow, PhysicalPosition } from '@tauri-apps/api/window'
import { listen } from '@tauri-apps/api/event'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { useTheme } from './composables/useTheme'
import { IS_LINUX } from './composables/usePlatform'
import { useI18n, waitLanguage } from './composables/useI18n'
import { searchableText } from './composables/noteText'
import { DEFAULT_NOTE_COLOR } from './composables/noteColors'
import { openNoteWindow } from './composables/useNoteWindows'
import { appliedMaterial, applyWindowMaterial } from './composables/useWindowMaterial'
import { useNoteStore } from './stores/notes'
import { useSettingsStore } from './stores/settings'
import NoteList from './components/NoteList.vue'
import SettingsPanel from './components/SettingsPanel.vue'
import WindowResizeHandles from './components/WindowResizeHandles.vue'
import type { Note } from './types'

const { isDark, mode, cycleTheme } = useTheme()
const { t } = useI18n()
const noteStore = useNoteStore()
const settings = useSettingsStore()

// 主窗口材质：设置变化（含 auto 解析）与主题切换时重设原生 DWM 背景
watch(
  [() => settings.settings.windowMaterial, isDark],
  () => {
    applyWindowMaterial(settings.settings.windowMaterial, isDark.value)
  },
  { immediate: true },
)

const materialOn = computed(() => appliedMaterial.value !== 'none')

// 圆角来源二选一：材质关闭时由页面自身圆角裁剪；材质开启时窗口圆角交给 DWM，
// 并通过 html 类去掉页面圆角，避免页面与 DWM 裁剪不一致露出缝隙。
// 同时按具体材质挂类，供样式区分云母/亚克力的底色透明度。
watch(
  appliedMaterial,
  (m) => {
    const root = document.documentElement.classList
    root.toggle('material-on', m !== 'none')
    root.toggle('material-mica', m === 'mica')
    root.toggle('material-acrylic', m === 'acrylic')
  },
  { immediate: true },
)
if (IS_LINUX) document.documentElement.classList.add('linux-ui')

const rootStyle = computed(() =>
  IS_LINUX || materialOn.value ? 'overflow: hidden;' : 'border-radius: 10px; overflow: hidden;',
)

const showSettings = ref(false)
const appWindow = getCurrentWindow()

// 自定义拖动实现，避免原生标题栏行为（右键菜单、双击最大化）
let isDragging = false
let dragStartX = 0
let dragStartY = 0
let dragDpr = 1
let windowStartX = 0
let windowStartY = 0
let lastX = 0
let lastY = 0
let pendingMove: { x: number; y: number } | null = null
let moveInFlight = false

async function startDragging(e: MouseEvent) {
  // 如果点击的是按钮或其子元素，不启动拖动
  const target = e.target as HTMLElement
  if (target.closest('button') || target.closest('.n-button')) {
    return
  }
  // 只响应左键
  if (e.button !== 0) return

  const pos = await appWindow.outerPosition()
  windowStartX = lastX = pos.x
  windowStartY = lastY = pos.y
  dragStartX = e.screenX
  dragStartY = e.screenY
  dragDpr = window.devicePixelRatio
  isDragging = true

  document.addEventListener('mousemove', onDragMove)
  document.addEventListener('mouseup', onDragEnd)
}

function onDragMove(e: MouseEvent) {
  if (!isDragging) return
  const dpr = window.devicePixelRatio
  if (dpr !== dragDpr) {
    // 拖到不同缩放的显示器：以当前光标和窗口位置为新基准，避免跳变
    dragDpr = dpr
    dragStartX = e.screenX
    dragStartY = e.screenY
    windowStartX = lastX
    windowStartY = lastY
  }
  // screenX/Y 是 CSS 像素，窗口位置是物理像素，需乘缩放比换算
  requestMove(
    Math.round(windowStartX + (e.screenX - dragStartX) * dpr),
    Math.round(windowStartY + (e.screenY - dragStartY) * dpr),
  )
}

// 同一时刻只允许一个 setPosition 在途，最新目标覆盖未发送的中间位置；
// 否则慢机器上 IPC 排队会让窗口越拖越落后于光标
function requestMove(x: number, y: number) {
  lastX = x
  lastY = y
  pendingMove = { x, y }
  if (moveInFlight) return
  moveInFlight = true
  void (async () => {
    while (pendingMove) {
      const next = pendingMove
      pendingMove = null
      try {
        await appWindow.setPosition(new PhysicalPosition(next.x, next.y))
      } catch {
        // 拖动中窗口被销毁（如快捷键关闭）时忽略
      }
    }
    moveInFlight = false
  })()
}

function onDragEnd() {
  isDragging = false
  document.removeEventListener('mousemove', onDragMove)
  document.removeEventListener('mouseup', onDragEnd)
}

const totalCount = computed(() => noteStore.notes.length)

// 标题栏主题按钮与「设置 - 主题模式」联动：系统 → 浅色 → 深色 循环
const themeTitle = computed(() => t('app.themeTitle', { label: t(`theme.${mode.value}`) }))
const themeIcon = computed(() => {
  if (mode.value === 'system') return 'i-lucide-monitor'
  return mode.value === 'dark' ? 'i-lucide-moon' : 'i-lucide-sun'
})

// 置顶便签排到最前，其余保持数据库返回顺序（updated_at DESC）
const sortedNotes = computed(() => {
  return [...noteStore.notes].sort((a, b) => Number(b.isPinned) - Number(a.isPinned))
})

// ===== 搜索：纯视图过滤，不改任何数据 =====
const searchOpen = ref(false)
const query = ref('')
const searchInputRef = ref<{ focus: () => void } | null>(null)

const isSearching = computed(() => searchOpen.value && query.value.trim() !== '')

const visibleNotes = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return sortedNotes.value
  return sortedNotes.value.filter(note => searchableText(note.title, note.content).includes(q))
})

function toggleSearch() {
  searchOpen.value = !searchOpen.value
  if (searchOpen.value) {
    nextTick(() => searchInputRef.value?.focus())
  } else {
    query.value = ''
  }
}

function clearSearch() {
  query.value = ''
  searchInputRef.value?.focus()
}

function handleGlobalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && searchOpen.value) {
    e.preventDefault()
    searchOpen.value = false
    query.value = ''
  }
}

// 窗口隐藏（收进托盘）后，搜索与多选状态都不保留
function handleVisibilityChange() {
  if (document.visibilityState !== 'hidden') return
  searchOpen.value = false
  query.value = ''
}

let unlistenNotesChanged: UnlistenFn | null = null
let unlistenRequestNewNote: UnlistenFn | null = null
let unlistenRestoreNotes: UnlistenFn | null = null

const loading = ref(true)

onMounted(async () => {
  await waitLanguage()
  await noteStore.loadNotes()
  loading.value = false
  // 全局快捷键在后端新建便签后刷新列表
  unlistenNotesChanged = await listen('notes-changed', () => {
    noteStore.loadNotes()
  })
  // 全局快捷键 / 托盘「新建便签」在后端建好库后，由前端创建独立窗口
  unlistenRequestNewNote = await listen<string>('request-new-note', async (event) => {
    await openNoteWindow(event.payload)
  })
  // 开机自启恢复上次未关闭的便签窗口
  unlistenRestoreNotes = await listen<string[]>('request-restore-notes', async (event) => {
    for (const id of event.payload) {
      await openNoteWindow(id, true)
    }
  })
  document.addEventListener('keydown', handleGlobalKeydown)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  if (unlistenNotesChanged) unlistenNotesChanged()
  if (unlistenRequestNewNote) unlistenRequestNewNote()
  if (unlistenRestoreNotes) unlistenRestoreNotes()
  document.removeEventListener('keydown', handleGlobalKeydown)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#D97706',
    primaryColorHover: '#B45309',
    primaryColorPressed: '#92400E',
    primaryColorSuppl: '#F59E0B',
    bodyColor: '#FFFBEB',
    cardColor: '#FFFFFF',
    textColorBase: '#1C1917',
    textColor1: '#1C1917',
    textColor2: '#78716C',
    textColor3: '#A8A29E',
    borderColor: '#E7E0CC',
    borderRadius: '8px',
  },
  Input: {
    borderRadius: '8px',
  },
  Button: {
    borderRadiusMedium: '8px',
  },
  Modal: {
    borderRadius: '12px',
  },
}

const darkThemeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#D97706',
    primaryColorHover: '#B45309',
    primaryColorPressed: '#92400E',
    primaryColorSuppl: '#F59E0B',
    bodyColor: '#1C1917',
    cardColor: '#292524',
    textColorBase: '#E7E0CC',
    textColor1: '#E7E0CC',
    textColor2: '#A8A29E',
    textColor3: '#78716C',
    borderColor: '#44403C',
    borderRadius: '8px',
  },
  Input: {
    borderRadius: '8px',
    color: '#292524',
    borderHoverColor: '#D97706',
    borderFocusColor: '#D97706',
    textColor: '#E7E0CC',
  },
  Button: {
    borderRadiusMedium: '8px',
  },
  Modal: {
    borderRadius: '12px',
    color: '#292524',
    textColor: '#E7E0CC',
  },
  Tabs: {
    tabTextColorActiveLine: '#D97706',
    barColor: '#D97706',
  },
  Switch: {
    railColorActive: '#D97706',
  },
  Checkbox: {
    colorChecked: '#D97706',
    borderChecked: '#D97706',
  },
  Radio: {
    buttonColorActive: '#D97706',
    textColorButtonActive: '#FFFFFF',
  },
  Tag: {
    colorWarning: '#D97706',
    textColorWarning: '#FFFFFF',
  },
  Popconfirm: {
    color: '#292524',
  },
}

async function handleNewNote() {
  try {
    const note = await noteStore.createNote(DEFAULT_NOTE_COLOR)
    if (note) {
      await openNoteWindow(note.id)
    }
  } catch (e) {
    console.error('Failed to create note:', e)
  }
}

async function handleClickNote(note: Note) {
  try {
    await openNoteWindow(note.id)
  } catch (e) {
    console.error('Failed to open editor:', e)
  }
}

function handlePinNote(note: Note) {
  noteStore.updateNote(note.id, { isPinned: !note.isPinned })
}

function handleDeleteNote(note: Note) {
  noteStore.deleteNote(note.id)
}

async function handleClose() {
  try {
    await appWindow.hide()
  } catch (e) {
    console.error('Failed to hide window:', e)
  }
}
</script>

<template>
  <n-config-provider
    :theme="isDark ? darkTheme : null"
    :theme-overrides="isDark ? darkThemeOverrides : themeOverrides"
    class="h-screen"
  >
    <div class="h-screen flex flex-col bg-background text-foreground font-ui dark:bg-[#1C1917] dark:text-[#E7E0CC]" :class="{ 'material-backdrop': materialOn }" :style="rootStyle">
      <!-- Title Bar -->
      <header class="titlebar h-10 flex items-center px-3 gap-2 bg-surface border-b border-border flex-shrink-0 select-none dark:bg-[#292524] dark:border-[#44403C]" @mousedown="startDragging">
        <!-- Drag Region: Logo + Title -->
        <div class="flex items-center gap-2 flex-1 drag-region">
          <img src="/src/assets/logo.png" class="w-5 h-5 rounded-md pointer-events-none" alt="Memo" />
          <span class="text-sm font-semibold tracking-tight pointer-events-none">Memo</span>
        </div>

        <!-- Action Buttons (outside drag region) -->
        <div class="flex items-center gap-2" style="-webkit-app-region: no-drag; pointer-events: auto;">
          <n-button quaternary circle size="tiny" :title="t('app.search')" @click="toggleSearch" style="pointer-events: auto;">
            <i class="i-lucide-search w-4 h-4" />
          </n-button>
          <n-button quaternary circle size="tiny" @click="cycleTheme" :title="themeTitle" style="pointer-events: auto;">
            <i :class="themeIcon" class="w-4 h-4" />
          </n-button>
          <n-button quaternary circle size="tiny" @click="showSettings = true" :title="t('common.settings')" style="pointer-events: auto;">
            <i class="i-lucide-settings w-4 h-4" />
          </n-button>
          <n-button quaternary circle size="tiny" class="close-btn" :title="t('common.close')" @click="handleClose" style="pointer-events: auto;">
            <i class="i-lucide-x w-4 h-4" />
          </n-button>
        </div>
      </header>

      <!-- Search Bar -->
      <div v-if="searchOpen" class="flex items-center gap-2 px-4 pt-3 flex-shrink-0">
        <n-input
          ref="searchInputRef"
          v-model:value="query"
          size="small"
          :placeholder="t('app.searchPlaceholder')"
          clearable
        >
          <template #prefix>
            <i class="i-lucide-search w-3.5 h-3.5 opacity-60" />
          </template>
        </n-input>
        <span class="text-xs opacity-60 whitespace-nowrap">
          {{ t('app.searchMatch', { matched: visibleNotes.length, total: totalCount }) }}
        </span>
      </div>

      <!-- Main Content -->
      <main class="flex-1 px-4 py-4 w-full overflow-y-auto">
        <div v-if="loading" class="h-full flex items-center justify-center">
          <n-spin size="large" />
        </div>
        <template v-else>
          <div class="flex items-center gap-2 mb-4">
            <h1 class="text-base font-bold">{{ t('app.allNotes') }}</h1>
            <n-tag round size="small" :bordered="false" type="warning">{{ totalCount }}</n-tag>
          </div>

          <NoteList
            v-if="visibleNotes.length > 0 || !isSearching"
            :notes="visibleNotes"
            @click-note="handleClickNote"
            @pin-note="handlePinNote"
            @delete-note="handleDeleteNote"
          />
          <n-empty v-else :description="t('app.searchEmpty')" class="py-16">
            <template #icon>
              <i class="i-lucide-search-x w-12 h-12 text-muted-fg opacity-40" />
            </template>
            <template #default>
              <n-button size="tiny" @click="clearSearch">{{ t('app.searchClear') }}</n-button>
            </template>
          </n-empty>
        </template>
      </main>

      <!-- FAB -->
      <n-button
        type="warning"
        strong
        round
        size="large"
        class="fab-btn"
        @mousedown.stop
        @click.stop="handleNewNote"
        :title="t('app.newNote')"
      >
        <template #icon>
          <i class="i-lucide-plus w-5 h-5" />
        </template>
      </n-button>

      <!-- Settings Panel -->
      <SettingsPanel v-if="showSettings" @close="showSettings = false" />
      <WindowResizeHandles />
    </div>
  </n-config-provider>
</template>

<style>
.close-btn {
  background-color: rgba(220, 38, 38, 0.15) !important;
}

.close-btn:hover {
  background-color: rgba(220, 38, 38, 0.3) !important;
  color: #DC2626 !important;
}

.fab-btn {
  position: fixed !important;
  bottom: 20px !important;
  right: 20px !important;
  width: 48px !important;
  height: 48px !important;
  z-index: 40 !important;
}

/* 云母/亚克力生效时页面底色改为半透明，露出原生 DWM 背景。
   云母是系统级的壁纸薄雾（强模糊+提亮），本身非常淡，叠色必须很薄才看得出；
   亚克力是实时模糊，自带明显质感，叠色可以稍厚。 */
html.material-mica .material-backdrop {
  background-color: rgba(255, 251, 235, 0.2) !important;
}

html.material-mica.dark .material-backdrop {
  background-color: rgba(28, 25, 23, 0.3) !important;
}

html.material-acrylic .material-backdrop {
  background-color: rgba(255, 251, 235, 0.35) !important;
}

html.material-acrylic.dark .material-backdrop {
  background-color: rgba(28, 25, 23, 0.35) !important;
}

/* 顶部操作栏不再单独叠色，与主体共用同一层半透明底色，透明度保持一致 */
html.material-mica .material-backdrop .titlebar,
html.material-acrylic .material-backdrop .titlebar {
  background-color: transparent !important;
}

/* 材质开启时便签卡片改为半透明毛玻璃。
   亚克力：再叠白描边勾勒玻璃边缘；云母：底色是平坦近白，卡片保持较浓色块 + 深描边保证分界 */
html.material-acrylic .note-card {
  background: color-mix(in srgb, var(--note-bg) 58%, transparent) !important;
  border-color: rgba(255, 255, 255, 0.45) !important;
}

html.material-mica .note-card {
  background: color-mix(in srgb, var(--note-bg) 92%, #64748B 8%) !important;
  border-color: rgba(0, 0, 0, 0.12) !important;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.07) !important;
}

html.material-on.dark .note-card {
  border-color: rgba(255, 255, 255, 0.12) !important;
}

html.material-mica.dark .note-card {
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3) !important;
}

/* 设置弹窗遮罩是独立的 fixed 层，盖在页面圆角之外会露出四角暗色，单独裁圆角 */
html:not(.linux-ui):not(.material-on) .n-modal-mask {
  border-radius: 10px;
}
</style>
