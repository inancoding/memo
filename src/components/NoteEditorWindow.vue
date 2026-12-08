<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { darkTheme } from 'naive-ui'
import type { GlobalThemeOverrides } from 'naive-ui'
import { getCurrentWindow, currentMonitor, availableMonitors, PhysicalSize, PhysicalPosition } from '@tauri-apps/api/window'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { invoke, convertFileSrc } from '@tauri-apps/api/core'
import { emit } from '@tauri-apps/api/event'
import { useTheme } from '@/composables/useTheme'
import { useI18n } from '@/composables/useI18n'
import { IS_LINUX } from '@/composables/usePlatform'
import { NOTE_PALETTE, DEFAULT_NOTE_COLOR, resolveNoteColor } from '@/composables/noteColors'
import { htmlToText } from '@/composables/noteText'
import WindowResizeHandles from '@/components/WindowResizeHandles.vue'
import type { Note, NoteColor } from '@/types'
import { NOTE_COLORS } from '@/types'

const { isDark } = useTheme()
const { t } = useI18n()
const appWindow = getCurrentWindow()

// 独立便签窗口：便签 id 写在启动 URL 里，自己加载、自己显示、关掉即销毁
const urlParams = new URLSearchParams(window.location.search)
const urlNoteId = urlParams.get('note')
// 仅启动恢复（autostart / 手动启动还原桌面便签）才还原贴边收起态；用户主动打开一律展开
const isRestoreLaunch = urlParams.get('restore') === '1'

const note = ref<Note | null>(null)
const isFocused = ref(false)
const editorRef = ref<HTMLDivElement | null>(null)
const noteId = ref<string | null>(null)
const isPinned = ref(false)

// 监听窗口关闭、大小变化、位置变化
let unlistenClose: (() => void) | null = null
let unlistenDragDrop: (() => void) | null = null
let unlistenResized: (() => void) | null = null
let unlistenMoved: (() => void) | null = null

// 防抖定时器
let resizeTimer: ReturnType<typeof setTimeout> | null = null
let moveTimer: ReturnType<typeof setTimeout> | null = null

// ===== 边缘自动隐藏（贴近左/右/顶边时滑出屏幕，仅露出窄条） =====
type SnapEdge = 'left' | 'right' | 'top'
const TRIGGER_DISTANCE = 24 // 触发吸附的距离（逻辑像素）
const BAR_SIZE = 6          // 收起后露出的窄条尺寸（逻辑像素）
const ANIM_DURATION = 220   // 动画时长 ms
const REHIDE_DELAY = 700    // 鼠标离开后重新收起的延迟 ms

const snappedEdge = ref<SnapEdge | null>(null)
const isHidden = ref(false)
let isAnimating = false
// 已贴边停靠并唤回时置真：抑制"按距离检测"的自动收起（否则贴边唤回会立即被判定为靠近边缘而反复收起）。
// 仅在用户主动拖动标题栏时清除，使其可重新吸附或脱离边缘。
let suppressAutoHide = false
let revealedPos: { x: number; y: number } | null = null
let rehideTimer: ReturnType<typeof setTimeout> | null = null
let animFrame = 0

// 边缘隐藏开关（读取主窗口写入的设置，localStorage 同源跨窗口共享）
// Linux 上合成器不允许程序把窗口移到屏幕外（setPosition 被夹回屏内），整条功能在 Linux 关闭。
function readEdgeHideSetting(): boolean {
  if (IS_LINUX) return false
  try {
    const s = JSON.parse(localStorage.getItem('memo-settings') || '{}')
    return s?.edgeHide === true
  } catch {
    return false
  }
}
const edgeHideEnabled = ref(readEdgeHideSetting())

// 收起后只留窄条：隐藏全部内容子元素（磨砂色膜保留，窄条与展开态同色）
const barOnly = computed(() => isHidden.value)

function handleStorageChange(e: StorageEvent) {
  if (e.key === 'memo-settings') edgeHideEnabled.value = readEdgeHideSetting()
}
// 关闭开关时，若当前处于收起状态则立即唤回并脱离停靠
watch(edgeHideEnabled, async (on) => {
  if (on) return
  cancelRehide()
  suppressAutoHide = false
  // 先清吸附边再唤回：revealFromEdge 会按当前吸附边落库，避免两条写入竞争
  snappedEdge.value = null
  if (isHidden.value) await revealFromEdge()
  persistEdgeState(null, false)
  await appWindow.setAlwaysOnTop(isPinned.value)
})

// 存档的吸附边只认三边；历史/未知值一律视为未吸附
function savedSnapEdge(v: Note['stickyEdge']): SnapEdge | null {
  return v === 'left' || v === 'right' || v === 'top' ? v : null
}

// 持久化贴边状态：空串约定为「脱离吸附」，后端把空串写成 NULL。
// 串行排队，避免收起 / 唤回连续触发时两条写库请求乱序。
let edgeSaveChain: Promise<void> = Promise.resolve()
function persistEdgeState(edge: SnapEdge | null, hidden: boolean) {
  if (!note.value) return
  const request = { id: note.value.id, stickyEdge: edge ?? '', isHidden: hidden }
  edgeSaveChain = edgeSaveChain
    .catch(() => {})
    .then(async () => {
      await invoke('update_note', { request })
    })
    .catch(console.error)
}

async function readGeometry() {
  const monitor = await currentMonitor()
  if (!monitor) return null
  const size = await appWindow.outerSize()
  const pos = await appWindow.outerPosition()
  return { monitor, size, pos, scale: monitor.scaleFactor || 1 }
}

// 屏幕外的那截区域是否被另一台显示器覆盖。跨两台屏接缝的窗口不能吸附，
// 否则会被拉到接缝处滑出视野。
async function overflowCovered(x: number, y: number, w: number, h: number) {
  if (w <= 0 || h <= 0) return false
  const monitors = await availableMonitors()
  return monitors.some(m =>
    x < m.position.x + m.size.width && x + w > m.position.x &&
    y < m.position.y + m.size.height && y + h > m.position.y
  )
}

async function detectSnapEdge(): Promise<SnapEdge | null> {
  const g = await readGeometry()
  if (!g) return null
  const { monitor, size, pos, scale } = g
  const trigger = TRIGGER_DISTANCE * scale
  const mLeft = monitor.position.x
  const mTop = monitor.position.y
  const mRight = mLeft + monitor.size.width
  const dTop = pos.y - mTop
  const dLeft = pos.x - mLeft
  const dRight = mRight - (pos.x + size.width)
  // 带符号距离：正数表示窗口还在屏内，负数表示已经越出屏幕。
  // 屏内距离 ≤ trigger 或越出屏幕（不限多少，只要露出去）都算贴边；
  // hideToEdge 按显示器绝对坐标拉回标准收起位置，越界多远都不会越推越远。
  const candidates: Array<{ edge: SnapEdge; d: number; overflow: [number, number, number, number] }> = [
    { edge: 'top', d: dTop, overflow: [pos.x, pos.y, size.width, -dTop] },
    { edge: 'left', d: dLeft, overflow: [pos.x, pos.y, -dLeft, size.height] },
    { edge: 'right', d: dRight, overflow: [mRight, pos.y, -dRight, size.height] },
  ]
  let best: SnapEdge | null = null
  let bestDist = Infinity
  for (const { edge, d, overflow } of candidates) {
    // 屏内超过 trigger 的不算；屏外且越界区域被另一台显示器覆盖的不算
    if (d > trigger) continue
    if (d < 0 && (await overflowCovered(...overflow))) continue
    const dist = Math.abs(d)
    if (dist >= bestDist) continue
    best = edge
    bestDist = dist
  }
  return best
}

// 把存档坐标夹回当前显示器可见区域，返回修正后的物理坐标
async function clampIntoMonitor(x: number, y: number) {
  const monitors = await availableMonitors()
  if (!monitors.length) return { x, y }
  const size = await appWindow.outerSize()
  const cx = x + size.width / 2
  const cy = y + size.height / 2
  const monitor = monitors.find(m =>
    cx >= m.position.x && cx < m.position.x + m.size.width &&
    cy >= m.position.y && cy < m.position.y + m.size.height
  ) ?? monitors[0]
  const minX = monitor.position.x
  const minY = monitor.position.y
  // 窗口比该屏还大时取下限，保证标题栏至少留在屏内
  const maxX = Math.max(minX, minX + monitor.size.width - size.width)
  const maxY = Math.max(minY, minY + monitor.size.height - size.height)
  return { x: Math.min(Math.max(x, minX), maxX), y: Math.min(Math.max(y, minY), maxY) }
}

async function windowBorder() {
  const outer = await appWindow.outerSize()
  const inner = await appWindow.innerSize()
  return {
    borderX: Math.max(0, Math.round((outer.width - inner.width) / 2)),
    borderY: Math.max(0, Math.round((outer.height - inner.height) / 2)),
  }
}

async function hiddenTarget(edge: SnapEdge) {
  const g = await readGeometry()
  if (!g) return null
  const { monitor, size, pos, scale } = g
  // 可调整大小的无边框窗口在 Windows 上有不可见的调整边框，outer 坐标含边框，
  // 而 DOM（把手条）在 client 区域内缩 border。必须补偿，否则露出的 client 窄条会被边框吃掉变成 0px。
  const { borderX, borderY } = await windowBorder()
  const bar = Math.round(BAR_SIZE * scale)
  const mLeft = monitor.position.x
  const mTop = monitor.position.y
  const mRight = mLeft + monitor.size.width
  // 目标：让 client 的可见窄条正好等于 bar 像素
  if (edge === 'right') return { x: Math.round(mRight - bar - borderX), y: pos.y }
  if (edge === 'left') return { x: Math.round(mLeft - size.width + bar + borderX), y: pos.y }
  return { x: pos.x, y: Math.round(mTop + bar + borderY - size.height) }
}

function animateWindow(fromX: number, fromY: number, toX: number, toY: number, onDone?: () => void) {
  cancelAnimationFrame(animFrame)
  isAnimating = true
  const start = performance.now()
  const ease = (t: number) => 1 - Math.pow(1 - t, 3)
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / ANIM_DURATION)
    const e = ease(t)
    const x = Math.round(fromX + (toX - fromX) * e)
    const y = Math.round(fromY + (toY - fromY) * e)
    appWindow.setPosition(new PhysicalPosition(x, y))
    if (t < 1) {
      animFrame = requestAnimationFrame(step)
    } else {
      isAnimating = false
      onDone?.()
    }
  }
  animFrame = requestAnimationFrame(step)
}

async function hideToEdge(edge: SnapEdge) {
  const pos = await appWindow.outerPosition()
  const target = await hiddenTarget(edge)
  if (!target) return
  const g = await readGeometry()
  if (!g) return
  const { borderX, borderY } = await windowBorder()
  const mLeft = g.monitor.position.x
  const mTop = g.monitor.position.y
  const mRight = mLeft + g.monitor.size.width
  const mBottom = mTop + g.monitor.size.height
  // 唤回位置：贴靠对应边缘（client 与屏幕边齐平，视觉上"停靠"无大缝隙），
  // 另一轴保持用户拖动的位置并夹取到屏幕内，保证整窗可见。
  let rx = pos.x
  let ry = pos.y
  if (edge === 'left') rx = mLeft - borderX
  else if (edge === 'right') rx = mRight - g.size.width + borderX
  else ry = mTop - borderY
  rx = Math.min(Math.max(rx, mLeft - borderX), mRight - g.size.width + borderX)
  ry = Math.min(Math.max(ry, mTop - borderY), mBottom - g.size.height + borderY)
  revealedPos = { x: Math.round(rx), y: Math.round(ry) }
  await appWindow.setAlwaysOnTop(true)
  // 动画开始前就落库，关机/强杀打断动画也能在下次启动还原
  persistEdgeState(edge, true)
  animateWindow(pos.x, pos.y, target.x, target.y, () => {
    isHidden.value = true
  })
}

async function revealFromEdge() {
  if (!isHidden.value || !revealedPos) return
  const pos = await appWindow.outerPosition()
  const target = revealedPos
  isHidden.value = false
  suppressAutoHide = true
  persistEdgeState(snappedEdge.value, false)
  animateWindow(pos.x, pos.y, target.x, target.y)
}

async function evaluateSnap() {
  if (!edgeHideEnabled.value || isAnimating || isHidden.value || suppressAutoHide) return
  const edge = await detectSnapEdge()
  if (edge) {
    snappedEdge.value = edge
    await hideToEdge(edge)
  } else if (snappedEdge.value) {
    snappedEdge.value = null
    persistEdgeState(null, false)
    await appWindow.setAlwaysOnTop(isPinned.value)
  }
}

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

// 用户主动拖动标题栏时解除停靠抑制，使其可重新吸附或脱离边缘
async function handleDragStart(e: MouseEvent) {
  // 只响应左键
  if (e.button !== 0) return
  // 如果点击的是按钮或其子元素，不启动拖动
  const target = e.target as HTMLElement
  if (target.closest('button') || target.closest('.n-button')) {
    return
  }
  suppressAutoHide = false
  cancelRehide()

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

function cancelRehide() {
  if (rehideTimer) { clearTimeout(rehideTimer); rehideTimer = null }
}

function scheduleRehide() {
  if (!edgeHideEnabled.value || !snappedEdge.value || isHidden.value || isFocused.value) return
  cancelRehide()
  rehideTimer = setTimeout(async () => {
    if (isFocused.value || isHidden.value || isAnimating) return
    // 实时复检：若用户已把便签拖离边缘则脱离停靠，不再收回
    const edge = await detectSnapEdge()
    if (edge) {
      snappedEdge.value = edge
      await hideToEdge(edge)
    } else {
      snappedEdge.value = null
      suppressAutoHide = false
      persistEdgeState(null, false)
      await appWindow.setAlwaysOnTop(isPinned.value)
    }
  }, REHIDE_DELAY)
}

// 鼠标是否在窗口内：编辑时鼠标移出会因 isFocused 抑制收起，
// 失焦（handleBlur）时靠它判断是否该补一次收起。
let isPointerOver = false

function handleWindowMouseEnter() {
  isPointerOver = true
  cancelRehide()
  if (edgeHideEnabled.value && isHidden.value) revealFromEdge()
}

function handleWindowMouseLeave() {
  isPointerOver = false
  if (isHidden.value) return
  if (edgeHideEnabled.value) scheduleRehide()
}

onMounted(async () => {
  // 边缘隐藏开关：读取设置并监听主窗口的变更（同源跨窗口 storage 事件）
  edgeHideEnabled.value = readEdgeHideSetting()
  window.addEventListener('storage', handleStorageChange)
  window.addEventListener('keydown', handleShortcut)

  // 独立便签窗口：从 URL 取便签 id，加载后自己显示
  noteId.value = urlNoteId
  await loadNote()
  // 建窗时 tao 调的那次 DeleteTab 会被"显示窗口"重新挂回任务栏，显示前补一次
  await appWindow.setSkipTaskbar(true).catch(console.error)
  await appWindow.show()
  await appWindow.setFocus()

  // 拦截窗口关闭事件：落库后销毁
  unlistenClose = await appWindow.onCloseRequested(async (event) => {
    event.preventDefault()
    await saveWindowGeometry()
    await drainPendingSave()
    await appWindow.destroy()
  })

  // 监听 Tauri 拖放事件（Webview 级别，v2 推荐方式）
  try {
    unlistenDragDrop = await getCurrentWebview().onDragDropEvent(async (event) => {
    if (event.payload.type === 'drop') {
      const paths = event.payload.paths
      for (const path of paths) {
        if (path.match(/\.(png|jpg|jpeg|gif|webp|bmp)$/i)) {
          const assetUrl = convertFileSrc(path)
          
          // 确保编辑器有焦点
          if (editorRef.value) {
            editorRef.value.focus()
            await nextTick()
          }
          
          // 插入图片
          if (editorRef.value) {
            const img = document.createElement('img')
            img.src = assetUrl
            img.className = 'editor-image'
            
            // 获取当前选区或追加到末尾
            const selection = window.getSelection()
            if (selection && selection.rangeCount > 0) {
              const range = selection.getRangeAt(0)
              range.deleteContents()
              range.insertNode(img)
              // 将光标移到图片后面
              range.setStartAfter(img)
              range.collapse(true)
            } else {
              editorRef.value.appendChild(img)
            }
            saveContent()
          }
        }
      }
    }
    })
  } catch (e) {
    console.error('Failed to register drag drop listener:', e)
  }

  // 监听窗口大小变化
  unlistenResized = await appWindow.onResized(async () => {
    if (resizeTimer) clearTimeout(resizeTimer)
    resizeTimer = setTimeout(async () => {
      await saveWindowGeometry()
    }, 500)
  })

  // 监听窗口位置变化
  unlistenMoved = await appWindow.onMoved(async () => {
    if (isAnimating) return
    if (moveTimer) clearTimeout(moveTimer)
    moveTimer = setTimeout(async () => {
      if (isAnimating || isHidden.value) return
      await saveWindowGeometry()
      await evaluateSnap()
    }, 500)
  })
})

onUnmounted(() => {
  if (unlistenClose) unlistenClose()
  if (unlistenDragDrop) unlistenDragDrop()
  if (unlistenResized) unlistenResized()
  if (unlistenMoved) unlistenMoved()
  if (resizeTimer) clearTimeout(resizeTimer)
  if (moveTimer) clearTimeout(moveTimer)
  if (inputTimer) clearTimeout(inputTimer)
  if (rehideTimer) clearTimeout(rehideTimer)
  clearRetryTimer()
  cancelAnimationFrame(animFrame)
  window.removeEventListener('storage', handleStorageChange)
  window.removeEventListener('keydown', handleShortcut)
})

async function saveWindowGeometry() {
  if (!note.value || isAnimating) return
  try {
    const size = await appWindow.innerSize()
    let x: number
    let y: number
    if (isHidden.value && revealedPos) {
      // 收起状态露出的是窄条，持久化收起前的可见位置
      x = revealedPos.x
      y = revealedPos.y
    } else {
      const pos = await appWindow.outerPosition()
      x = pos.x
      y = pos.y
      revealedPos = { x, y }
    }
    await invoke('update_note', {
      request: {
        id: note.value.id,
        width: size.width,
        height: size.height,
        positionX: x,
        positionY: y,
      }
    })
  } catch (e) {
    console.error('Failed to save window geometry:', e)
  }
}

async function loadNote() {
  if (!noteId.value) return
  edgeHideEnabled.value = readEdgeHideSetting()
  resetSaveState()
  try {
    const notes = await invoke<Note[]>('get_notes')
    note.value = notes.find(n => n.id === noteId.value) || null
    // 便签已被删除（开机自启恢复时可能遇到），销毁窗口避免永远转圈
    if (!note.value) {
      await appWindow.destroy()
      return
    }
    if (editorRef.value) {
      await nextTick()
      editorRef.value.innerHTML = note.value.content
      applyAutoLinks()
      // 上次保存失败时留在临时文件里的那份比数据库新，需要覆盖回来
      await applyRecoveryIfNeeded()

      // 恢复窗口大小和位置
      if (note.value.width && note.value.height) {
        await appWindow.setSize(new PhysicalSize(note.value.width, note.value.height))
      }
      if (note.value.positionX !== null && note.value.positionX !== undefined && 
          note.value.positionY !== null && note.value.positionY !== undefined) {
        // 存档坐标可能已经不在任何屏幕内（换过显示器 / 收起状态下保存），直接恢复会让便签"消失"
        const placed = await clampIntoMonitor(note.value.positionX, note.value.positionY)
        await appWindow.setPosition(new PhysicalPosition(placed.x, placed.y))
        revealedPos = placed
      }
      // 打开便签是用户主动要看它：这次位置恢复触发的 moved 事件不能再把它收进边缘，
      // 等用户真的拖动标题栏时再恢复贴边收起（startDragging 会清掉这个抑制标记）。
      suppressAutoHide = true
      isHidden.value = false
      snappedEdge.value = null

      // 贴边状态还原：只有启动恢复才回到收起态；手动打开保持展开，存档留给下次启动。
      // 收起位在 show 之前直接定位好，避免先展开再滑走。
      const savedEdge = savedSnapEdge(note.value.stickyEdge)
      if (!edgeHideEnabled.value) {
        if (savedEdge || note.value.isHidden) persistEdgeState(null, false)
      } else if (isRestoreLaunch && savedEdge) {
        const detected = await detectSnapEdge()
        if (detected) {
          snappedEdge.value = detected
          if (note.value.isHidden && revealedPos) {
            const target = await hiddenTarget(detected)
            if (target) {
              await appWindow.setPosition(new PhysicalPosition(target.x, target.y))
              isHidden.value = true
            }
          }
          if (!isHidden.value && (note.value.isHidden || detected !== savedEdge)) {
            persistEdgeState(detected, false)
          }
        } else {
          // 显示器布局变化导致存档的贴边位置失效，清掉避免下次继续误收起
          persistEdgeState(null, false)
        }
      } else if (isRestoreLaunch && note.value.isHidden) {
        persistEdgeState(null, false)
      }

      // 恢复置顶状态，与主窗口列表保持一致；收起态保持置顶让窄条可见
      isPinned.value = note.value.isPinned
      await appWindow.setAlwaysOnTop(isPinned.value || isHidden.value)
      await updateWindowTitle()
    }
  } catch (e) {
    console.error('Failed to load note:', e)
  }
}

// 窗口标题取便签内容首行（去 HTML），最长 50 字；空内容回退到应用名
async function updateWindowTitle() {
  if (!note.value) return
  const text = htmlToText(note.value.content)
  const firstLine = text.split('\n').find((l) => l.trim()) || 'Memo Editor'
  const title = firstLine.slice(0, 50)
  await appWindow.setTitle(title).catch(console.error)
}

const noteColor = computed<NoteColor>(() => resolveNoteColor(note.value?.color ?? DEFAULT_NOTE_COLOR))

const isGlass = computed(() => noteColor.value === 'glass')

const noteBg = computed(() => {
  const c = NOTE_COLORS[noteColor.value]
  return isDark.value ? c.dark : c.light
})

const noteTextColor = computed(() => {
  const c = NOTE_COLORS[noteColor.value]
  return isDark.value ? c.darkText : c.text
})

// 便签窗口统一为纯 CSS 磨砂：颜色作为半透明薄膜叠在 backdrop 模糊上，
// 聚焦/失焦外观一致；毛玻璃便签不加色膜（背景/边框/文字色由 .is-glass 提供）。
function tintOf(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 0xff}, ${(n >> 8) & 0xff}, ${n & 0xff}, ${alpha})`
}

const windowStyle = computed<Record<string, string> | undefined>(() => {
  if (isGlass.value) return undefined
  return {
    background: tintOf(noteBg.value, isDark.value ? 0.8 : 0.85),
    color: noteTextColor.value,
  }
})

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#D97706',
    primaryColorHover: '#B45309',
    primaryColorPressed: '#92400E',
    borderRadius: '8px',
  },
}

function handleFocus() {
  isFocused.value = true
}

function handleBlur() {
  isFocused.value = false
  refreshAutoLinks()
  saveContent()
  // 编辑结束后窗口失焦（点击别处/桌面）：鼠标已不在窗口上，补一次贴边收起
  if (!isPointerOver) scheduleRehide()
}

// 输入时实时检测链接（防抖），并保持光标位置
let inputTimer: ReturnType<typeof setTimeout> | null = null
function handleInput() {
  if (inputTimer) clearTimeout(inputTimer)
  inputTimer = setTimeout(() => {
    refreshAutoLinks()
    saveContent()
  }, 600)
}

// 光标标记：字符偏移无法区分「上一行末尾」与「下一行开头」，
// 列表回车后按偏移还原会把光标弹回上一行末尾，改用零宽字符占位。
const CARET_MARKER = '\uFEFF'

function markCaret(root: HTMLElement): boolean {
  if (document.activeElement !== root) return false
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return false
  const range = sel.getRangeAt(0)
  if (!root.contains(range.startContainer)) return false
  const el =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement
  if (el?.closest('[contenteditable="false"]')) return false
  range.insertNode(document.createTextNode(CARET_MARKER))
  return true
}

function restoreCaret(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode() as Text | null
  while (node) {
    const idx = node.data.indexOf(CARET_MARKER)
    if (idx >= 0) {
      node.deleteData(idx, CARET_MARKER.length)
      const sel = window.getSelection()
      if (sel) {
        const range = document.createRange()
        range.setStart(node, idx)
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
      }
      return
    }
    node = walker.nextNode() as Text | null
  }
}

// 重新检测链接：先移除旧高亮再重新应用，光标位置靠标记还原
function refreshAutoLinks() {
  const root = editorRef.value
  if (!root) return
  const marked = markCaret(root)
  removeAutoLinks()
  applyAutoLinks()
  if (marked) restoreCaret(root)
}

// 序列化编辑器内容；移除自动链接高亮，保证存库的是纯净文本
function serializeContent(): string | null {
  if (!note.value || !editorRef.value) return null
  const clone = editorRef.value.cloneNode(true) as HTMLElement
  clone.querySelectorAll('.auto-link').forEach(span => {
    const text = document.createTextNode(span.textContent || '')
    span.replaceWith(text)
  })
  clone.normalize()
  return clone.innerHTML
}

// ===== 自动保存：失败可见 + 保留内容 + 指数退避重试 + 兜底落盘 =====
const RETRY_BASE_MS = 2000
const RETRY_MAX_MS = 30000
// 连续失败到达这个次数就写临时文件，此后即使程序被强杀内容也能找回
const RECOVERY_AFTER_FAILS = 3

const saveFailed = ref(false)
const saveError = ref('')
const savedToFallback = ref(false)
const recoveredHint = ref(false)

let pendingContent: string | null = null
let worker: Promise<void> | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let retryDelayMs = 0
let failCount = 0
let draining = false

function clearRetryTimer() {
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
}

function scheduleRetry() {
  if (retryTimer || draining) return
  retryDelayMs = Math.min(retryDelayMs ? retryDelayMs * 2 : RETRY_BASE_MS, RETRY_MAX_MS)
  retryTimer = setTimeout(() => {
    retryTimer = null
    void runSaveWorker()
  }, retryDelayMs)
}

// 单次写入数据库；失败时保留 pendingContent 并安排退避重试
async function saveOnce(id: string, content: string): Promise<boolean> {
  try {
    await invoke('update_note', { request: { id, content } })
    failCount = 0
    retryDelayMs = 0
    clearRetryTimer()
    saveFailed.value = false
    saveError.value = ''
    emit('notes-changed')
    if (savedToFallback.value) {
      savedToFallback.value = false
      await invoke('clear_recovery_content', { noteId: id }).catch(() => {})
    }
    // 等库期间用户又改了内容，交给下一轮循环
    if (pendingContent === content) pendingContent = null
    return true
  } catch (e) {
    failCount += 1
    saveFailed.value = true
    saveError.value = e instanceof Error ? e.message : String(e)
    if (failCount >= RECOVERY_AFTER_FAILS) {
      try {
        await invoke('write_recovery_content', { noteId: id, content })
        savedToFallback.value = true
      } catch {
        // 兜底文件也写不了，只能继续把内容留在窗口里重试
      }
    }
    scheduleRetry()
    return false
  }
}

// 串行保存：任何时刻只有一个写入循环在跑，循环会把期间新增的内容一并存完
function runSaveWorker(): Promise<void> {
  if (worker) return worker
  worker = (async () => {
    try {
      while (pendingContent !== null) {
        const id = note.value?.id
        if (!id) {
          pendingContent = null
          return
        }
        if (!(await saveOnce(id, pendingContent))) return
      }
    } finally {
      worker = null
    }
  })()
  return worker
}

function saveContent() {
  const content = serializeContent()
  if (content === null) return
  pendingContent = content
  void runSaveWorker()
}

// 关窗 / 切换便签前调用：最多再试两轮，仍写不进就把最新内容落临时文件
async function drainPendingSave() {
  const content = serializeContent()
  if (content !== null) pendingContent = content
  draining = true
  clearRetryTimer()
  try {
    for (let i = 0; i < 2 && pendingContent !== null; i++) {
      await runSaveWorker()
    }
    const id = note.value?.id
    if (pendingContent !== null && id && !savedToFallback.value) {
      try {
        await invoke('write_recovery_content', { noteId: id, content: pendingContent })
        savedToFallback.value = true
      } catch {
        /* 提示保持可见 */
      }
    }
  } finally {
    draining = false
  }
}

function retryNow() {
  failCount = 0
  retryDelayMs = 0
  clearRetryTimer()
  saveContent()
}

function resetSaveState() {
  pendingContent = null
  failCount = 0
  retryDelayMs = 0
  savedToFallback.value = false
  clearRetryTimer()
  saveFailed.value = false
  saveError.value = ''
}

// 上次写入失败留在磁盘上的内容比数据库里的新，读回替换并告知用户
async function applyRecoveryIfNeeded() {
  recoveredHint.value = false
  if (!note.value || !editorRef.value) return
  let recovery: string | null = null
  try {
    recovery = await invoke<string | null>('read_recovery_content', { noteId: note.value.id })
  } catch {
    return
  }
  if (recovery === null) return
  savedToFallback.value = true
  if (recovery !== note.value.content) {
    note.value.content = recovery
    editorRef.value.innerHTML = recovery
    applyAutoLinks()
  }
  recoveredHint.value = true
  pendingContent = recovery
  void runSaveWorker()
}

const saveFailText = computed(() =>
  t(savedToFallback.value ? 'editor.saveFailedStaged' : 'editor.saveFailedMemory'),
)

// ===== 自动识别网址 / 邮箱 / 手机号并高亮 =====
const AUTO_LINK_RE =
  /(?:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})|(?:https?:\/\/[^\s<>"'\u0080-\uFFFF]+)|(?:www\.[^\s<>"'\u0080-\uFFFF]+)|(?:\b1[3-9]\d{9}\b)/g
const TRAILING_PUNCT_RE = /[.,;:!?)\]}。，；：！？、》」』】)]$/

function detectLinkType(s: string): 'email' | 'url' | 'phone' {
  if (s.includes('@')) return 'email'
  if (/^(https?:\/\/|www\.)/i.test(s)) return 'url'
  return 'phone'
}

function applyAutoLinks() {
  const root = editorRef.value
  if (!root) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT
      const parent = node.parentElement
      if (!parent) return NodeFilter.FILTER_REJECT
      if (parent.closest('.auto-link')) return NodeFilter.FILTER_REJECT
      const tag = parent.tagName
      if (tag === 'SCRIPT' || tag === 'STYLE') return NodeFilter.FILTER_REJECT
      return NodeFilter.FILTER_ACCEPT
    },
  })
  const textNodes: Text[] = []
  let cur: Node | null
  while ((cur = walker.nextNode())) textNodes.push(cur as Text)
  textNodes.forEach(linkifyTextNode)
}

function linkifyTextNode(node: Text) {
  const text = node.nodeValue || ''
  AUTO_LINK_RE.lastIndex = 0
  let match: RegExpExecArray | null
  const frag = document.createDocumentFragment()
  let lastIndex = 0
  let found = false
  while ((match = AUTO_LINK_RE.exec(text))) {
    const raw = match[0]
    const start = match.index
    // 去掉结尾的标点，避免把句号等并入链接
    let endTrim = raw.length
    while (endTrim > 1 && TRAILING_PUNCT_RE.test(raw.slice(0, endTrim))) endTrim--
    const core = raw.slice(0, endTrim)
    const trail = raw.slice(endTrim)
    if (!core) continue
    if (start > lastIndex) frag.appendChild(document.createTextNode(text.slice(lastIndex, start)))
    const span = document.createElement('span')
    span.className = 'auto-link'
    span.setAttribute('data-type', detectLinkType(core))
    span.textContent = core
    frag.appendChild(span)
    if (trail) frag.appendChild(document.createTextNode(trail))
    lastIndex = start + raw.length
    found = true
  }
  if (!found) return
  if (lastIndex < text.length) frag.appendChild(document.createTextNode(text.slice(lastIndex)))
  node.parentNode?.replaceChild(frag, node)
}

function removeAutoLinks() {
  const root = editorRef.value
  if (!root) return
  root.querySelectorAll('.auto-link').forEach(span => {
    const text = document.createTextNode(span.textContent || '')
    span.replaceWith(text)
  })
  root.normalize()
}

// 点击链接：网址用浏览器打开，邮箱用系统邮箱，手机号拨号
function openAutoLink(el: HTMLElement) {
  const raw = (el.textContent || '').trim()
  if (!raw) return
  const type = el.getAttribute('data-type') || detectLinkType(raw)
  let url = raw
  if (type === 'email') {
    url = `mailto:${raw}`
  } else if (type === 'phone') {
    url = `tel:${raw}`
  } else if (/^www\./i.test(raw)) {
    url = `https://${raw}`
  }
  invoke('plugin:shell|open', { path: url }).catch(err => {
    console.error('Failed to open link:', err)
  })
}

function execCmd(command: string, value?: string) {
  document.execCommand(command, false, value)
  editorRef.value?.focus()
}

function insertCheckbox() {
  const editor = editorRef.value
  if (!editor) return
  editor.focus()

  const taskItem = document.createElement('div')
  taskItem.className = 'task-item'
  taskItem.innerHTML = '<label class="n-checkbox-wrapper" contenteditable="false"><input type="checkbox" class="n-checkbox-input" /><span class="n-checkbox-box"><span class="n-checkbox-icon"></span></span></label><span class="task-text"><br></span>'

  const selection = window.getSelection()
  if (selection && selection.rangeCount > 0) {
    const range = selection.getRangeAt(0)
    range.deleteContents()
    range.insertNode(taskItem)
    // 光标定位到新复选框的文本区，不换行
    const textEl = taskItem.querySelector('.task-text')
    if (textEl) {
      const newRange = document.createRange()
      newRange.setStart(textEl, 0)
      newRange.collapse(true)
      selection.removeAllRanges()
      selection.addRange(newRange)
    }
  } else {
    editor.appendChild(taskItem)
  }
  saveContent()
}

function handleKeydown(e: KeyboardEvent) {
  // 删除选中的图片
  if ((e.key === 'Delete' || e.key === 'Backspace') && resizingImage.value) {
    e.preventDefault()
    resizingImage.value.remove()
    resizingImage.value = null
    saveContent()
    return
  }

  if (e.key === 'Enter' && !e.shiftKey) {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return
    
    const range = selection.getRangeAt(0)
    let node: Node | null = range.startContainer
    
    // 向上查找 task-item
    while (node && node !== editorRef.value) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element
        if (el.classList?.contains('task-item')) {
          e.preventDefault()
          
          // 检查当前 task-item 的文本是否为空（只检查纯文本，忽略 <br>）
          const textEl = el.querySelector('.task-text')
          const textContent = textEl?.textContent?.replace(/\u200B/g, '').trim() || ''
          const isEmpty = textContent === ''
          
          if (isEmpty) {
            // 空的复选框行，删除它并创建普通行
            const newDiv = document.createElement('div')
            newDiv.innerHTML = '<br>'
            el.replaceWith(newDiv)
            const newRange = document.createRange()
            newRange.setStart(newDiv, 0)
            newRange.collapse(true)
            selection.removeAllRanges()
            selection.addRange(newRange)
          } else {
            // 非空，创建新的复选框行
            const newTaskItem = document.createElement('div')
            newTaskItem.className = 'task-item'
            newTaskItem.innerHTML = '<label class="n-checkbox-wrapper" contenteditable="false"><input type="checkbox" class="n-checkbox-input" /><span class="n-checkbox-box"><span class="n-checkbox-icon"></span></span></label><span class="task-text"><br></span>'
            el.after(newTaskItem)
            // 将光标移到新行的文本区
            const newTextEl = newTaskItem.querySelector('.task-text')
            if (newTextEl) {
              const newRange = document.createRange()
              newRange.setStart(newTextEl, 0)
              newRange.collapse(true)
              selection.removeAllRanges()
              selection.addRange(newRange)
            }
          }
          saveContent()
          return
        }
      }
      node = node.parentNode
    }
  }
}

function insertImage() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = () => {
    const file = input.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      document.execCommand('insertHTML', false, `<img src="${reader.result}" class="editor-image" />`)
    }
    reader.readAsDataURL(file)
  }
  input.click()
}

function handleDrop(e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  const files = e.dataTransfer?.files
  if (!files || files.length === 0) return
  for (const file of Array.from(files)) {
    if (!file.type.startsWith('image/')) continue
    const reader = new FileReader()
    reader.onload = () => {
      document.execCommand('insertHTML', false, `<img src="${reader.result}" class="editor-image" />`)
      saveContent()
    }
    reader.readAsDataURL(file)
  }
}

function handleDragOver(e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'copy'
  }
}

function handleDragEnter(e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
}

function handleDragLeave(e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
}

// 图片点击调整大小
const resizingImage = ref<HTMLImageElement | null>(null)
const resizeHandlePos = ref({ left: '0px', top: '0px' })
let startX = 0
let startWidth = 0

function updateResizeHandlePosition() {
  if (!resizingImage.value) return
  const rect = resizingImage.value.getBoundingClientRect()
  resizeHandlePos.value = {
    left: rect.right - 6 + 'px',
    top: rect.bottom - 6 + 'px',
  }
}

const resizeHandleStyle = computed(() => {
  if (!resizingImage.value) return { display: 'none' }
  return {
    left: resizeHandlePos.value.left,
    top: resizeHandlePos.value.top,
  }
})

function handleEditorClick(e: MouseEvent) {
  const target = e.target as HTMLElement
  // 点击自动识别的链接：打开网址 / 邮箱 / 拨号
  const linkEl = target.closest('.auto-link') as HTMLElement | null
  if (linkEl) {
    e.preventDefault()
    e.stopPropagation()
    openAutoLink(linkEl)
    return
  }
  if (target.tagName === 'IMG') {
    document.querySelectorAll('.editor-content img.selected').forEach(img => img.classList.remove('selected'))
    target.classList.add('selected')
    resizingImage.value = target as HTMLImageElement
    nextTick(() => updateResizeHandlePosition())
  } else {
    document.querySelectorAll('.editor-content img.selected').forEach(img => img.classList.remove('selected'))
    resizingImage.value = null
  }
}

function handleResizeStart(e: MouseEvent) {
  if (!resizingImage.value) return
  e.preventDefault()
  startX = e.clientX
  startWidth = resizingImage.value.offsetWidth
  document.addEventListener('mousemove', handleResizeMove)
  document.addEventListener('mouseup', handleResizeEnd)
}

function handleResizeMove(e: MouseEvent) {
  if (!resizingImage.value) return
  const diff = e.clientX - startX
  const newWidth = Math.max(50, startWidth + diff)
  resizingImage.value.style.width = newWidth + 'px'
  // 更新手柄位置
  updateResizeHandlePosition()
}

function handleResizeEnd() {
  document.removeEventListener('mousemove', handleResizeMove)
  document.removeEventListener('mouseup', handleResizeEnd)
  saveContent()
}

function changeColor(color: NoteColor) {
  if (!note.value) return
  note.value.color = color
  invoke('update_note', { request: { id: note.value.id, color } })
    .then(() => emit('notes-changed'))
    .catch(console.error)
}

async function handleClose() {
  await drainPendingSave()
  await appWindow.destroy()
}

async function togglePin() {
  const next = !isPinned.value
  try {
    // 吸附到边缘时始终保持置顶，确保窄条可见
    await appWindow.setAlwaysOnTop(next || !!snappedEdge.value)
  } catch (e) {
    console.error('setAlwaysOnTop failed:', e)
    return
  }
  isPinned.value = next
  if (!note.value) return
  invoke('update_note', { request: { id: note.value.id, isPinned: next } })
    .then(() => emit('notes-changed'))
    .catch(console.error)
}

// 窗口内快捷键：Ctrl+S 立即保存（等待写入结果）、Ctrl+W 关窗
async function handleShortcut(e: KeyboardEvent) {
  if (!e.ctrlKey || e.altKey || e.metaKey) return
  const key = e.key.toLowerCase()
  if (key === 's' && !e.shiftKey) {
    e.preventDefault()
    await drainPendingSave()
  } else if (key === 'w' && !e.shiftKey) {
    e.preventDefault()
    await handleClose()
  }
}

const colorEntries = NOTE_PALETTE.map((key) => [key, NOTE_COLORS[key]] as const)
</script>

<template>
  <n-config-provider
    :theme="isDark ? darkTheme : null"
    :theme-overrides="themeOverrides"
  >
    <div
      class="editor-window"
      :class="{ 'is-glass': isGlass, 'is-linux': IS_LINUX, 'is-blur': !isGlass, 'is-frosted': barOnly }"
      :style="windowStyle"
      @mouseenter="handleWindowMouseEnter"
      @mouseleave="handleWindowMouseLeave"
    >
      <!-- 便签内容加载中的转圈动画 -->
      <div v-if="!note" class="absolute inset-0 z-50 flex items-center justify-center">
        <n-spin size="medium" />
      </div>

      <!-- 收起后露出的把手条：背景由窗口根节点绘制（色膜或实色），这里只保留定位层 -->
      <div
        v-if="isHidden && snappedEdge"
        class="edge-handle"
        :class="`edge-${snappedEdge}`"
      />

      <!-- 保存失败常驻提示：成功之前不消失，避免用户以为内容已经存下来了 -->
      <div v-if="saveFailed" class="save-notice is-error" :title="saveError">
        <i class="i-lucide-triangle-alert w-3.5 h-3.5 shrink-0" />
        <span class="save-notice-text">{{ saveFailText }}</span>
        <n-button text size="tiny" @click="retryNow">{{ t('editor.retryNow') }}</n-button>
      </div>
      <div v-else-if="recoveredHint" class="save-notice is-info">
        <i class="i-lucide-circle-check w-3.5 h-3.5 shrink-0" />
        <span class="save-notice-text">{{ t('editor.recovered') }}</span>
        <n-button text size="tiny" :title="t('editor.gotIt')" @click="recoveredHint = false">{{ t('editor.gotIt') }}</n-button>
      </div>

      <!-- Title Bar / Drag Region -->
      <div class="titlebar" @mousedown="handleDragStart">
        <!-- Color Dots (visible on focus) -->
        <div class="color-dots" :class="{ 'color-dots-visible': isFocused }">
          <button
            v-for="[key, val] in colorEntries"
            :key="key"
            class="w-3.5 h-3.5 rounded-full border-none cursor-pointer transition-all hover:scale-115"
            :class="{ 'ring-2 ring-primary ring-offset-1': noteColor === key }"
            :style="key === 'glass'
              ? { background: 'rgb(255 255 255 / 0.35)', backdropFilter: 'blur(4px)', border: '1px solid rgb(255 255 255 / 0.85)', boxShadow: '0 0 0 1px rgba(0,0,0,0.1)' }
              : { background: isDark ? val.dark : val.light, boxShadow: '0 0 0 1px rgba(0,0,0,0.1)' }"
            @mousedown.prevent="changeColor(key)"
          />
        </div>
        <div class="flex-1" />
        <div class="close-btn-container no-drag">
          <n-button text size="tiny" :title="isPinned ? t('editor.unpin') : t('editor.pin')" @mousedown.prevent="togglePin">
            <i class="i-lucide-pin w-5 h-5" :style="{ color: isPinned ? '#D97706' : undefined }" />
          </n-button>
          <n-button text size="tiny" :title="t('common.close')" @mousedown.prevent="handleClose">
            <i class="i-lucide-x w-5 h-5" />
          </n-button>
        </div>
      </div>

      <!-- Editor Area -->
      <div
        ref="editorRef"
        class="editor-content"
        :class="{ 'editor-focused': isFocused }"
        contenteditable="true"
        suppress-content-editable-warning
        @focus="handleFocus"
        @blur="handleBlur"
        @input="handleInput"
        @click="handleEditorClick"
        @keydown="handleKeydown"
        @scroll="updateResizeHandlePosition"
        @drop="handleDrop"
        @dragover="handleDragOver"
        @dragenter="handleDragEnter"
        @dragleave="handleDragLeave"
        :data-placeholder="t('editor.placeholder')"
      />

      <!-- Image Resize Handle -->
      <div
        v-if="resizingImage"
        class="image-resize-handle"
        :style="resizeHandleStyle"
        @mousedown="handleResizeStart"
      />

      <!-- Formatting Toolbar (visible on focus) -->
      <div class="toolbar" :class="{ 'toolbar-visible': isFocused }">
        <n-button text size="small" :title="t('editor.bold')" @mousedown.prevent="execCmd('bold')">
          <i class="i-lucide-bold w-5 h-5" />
        </n-button>
        <n-button text size="small" :title="t('editor.italic')" @mousedown.prevent="execCmd('italic')">
          <i class="i-lucide-italic w-5 h-5" />
        </n-button>
        <n-button text size="small" :title="t('editor.underline')" @mousedown.prevent="execCmd('underline')">
          <i class="i-lucide-underline w-5 h-5" />
        </n-button>
        <n-button text size="small" :title="t('editor.strike')" @mousedown.prevent="execCmd('strikeThrough')">
          <i class="i-lucide-strikethrough w-5 h-5" />
        </n-button>
        <div class="toolbar-divider" />
        <n-button text size="small" :title="t('editor.bulletList')" @mousedown.prevent="execCmd('insertUnorderedList')">
          <i class="i-lucide-list w-5 h-5" />
        </n-button>
        <n-button text size="small" :title="t('editor.numberList')" @mousedown.prevent="execCmd('insertOrderedList')">
          <i class="i-lucide-list-ordered w-5 h-5" />
        </n-button>
        <n-button text size="small" :title="t('editor.checkbox')" @mousedown.prevent="insertCheckbox">
          <i class="i-lucide-check-square w-5 h-5" />
        </n-button>
        <div class="toolbar-divider" />
        <n-button text size="small" :title="t('editor.image')" @mousedown.prevent="insertImage">
          <i class="i-lucide-image w-5 h-5" />
        </n-button>
      </div>
    </div>
    <!-- 收起时不挂调整大小把手：它的 6px 边条盖在窗口边缘，会吞掉窄条上的 hover 唤回事件 -->
    <WindowResizeHandles v-if="!isHidden" />
  </n-config-provider>
</template>

<style>
.editor-window {
  position: relative;
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 10px;
  /* 始终预留 1px 边框（默认透明），保证各配色切换时盒模型一致、内容不跳动 */
  border: 1px solid transparent;
}

/* deepin 等 Linux 的 WebKitGTK 拿不到窗口 alpha，圆角外的透明像素会被涂成黑方块，
   所以 Linux 下不做客户端圆角，整块矩形铺满窗口，交给系统合成器切角。 */
.editor-window.is-linux {
  border-radius: 0;
}

/* 毛玻璃主题（颜色栏第一项）：原来的 CSS 磨砂效果 */
.editor-window.is-glass {
  background: rgb(255 255 255 / 0.35);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-color: rgb(255 255 255 / 0.5);
  color: #123047;
}

.dark .editor-window.is-glass {
  background: rgb(24 24 28 / 0.35);
  border-color: rgb(255 255 255 / 0.12);
  color: #e5e7eb;
}

/* 其他配色：便签色薄膜（内联样式）叠在亚克力式的强模糊上：
   提高不透明度并加大模糊/饱和，避免透出太多背景细节显得"太透" */
.editor-window.is-blur {
  backdrop-filter: blur(56px) saturate(1.3);
  -webkit-backdrop-filter: blur(56px) saturate(1.3);
}

/* 收起后露出的把手条（不透明，保证可见且可 hover 唤回；颜色由内联样式跟随便签配色） */
.edge-handle {
  position: absolute;
  z-index: 60;
  pointer-events: none;
}

/* 吸附右边：窗口右移，露出窗口左边 */
.edge-handle.edge-right {
  top: 0;
  left: 0;
  width: 4px;
  height: 100%;
}

/* 吸附左边：窗口左移，露出窗口右边 */
.edge-handle.edge-left {
  top: 0;
  right: 0;
  width: 4px;
  height: 100%;
}

/* 吸附顶边：窗口上移，露出窗口底边 */
.edge-handle.edge-top {
  bottom: 0;
  left: 0;
  width: 100%;
  height: 4px;
}

/* 收起：只留窄条——背景（色膜或实色）由根节点绘制，其余内容子元素全部隐藏 */
.editor-window.is-frosted > :not(.edge-handle) {
  visibility: hidden;
}

/* 保存失败 / 已恢复提示：绝对定位贴在标题栏下方，不改动盒模型以免影响内容位置 */
.save-notice {
  position: absolute;
  top: 36px;
  left: 0;
  right: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: #fff;
}

.save-notice.is-error {
  background: rgb(153 27 27 / 0.94);
}

.save-notice.is-info {
  background: rgb(30 64 175 / 0.94);
}

.save-notice-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.save-notice .n-button,
.save-notice .n-button:hover {
  color: #fff !important;
}

.titlebar {
  height: 36px;
  display: flex;
  align-items: center;
  padding: 0 10px;
  gap: 8px;
  flex-shrink: 0;
}

.color-dots {
  display: flex;
  gap: 6px;
  align-items: center;
  opacity: 0;
  transform: translateY(-100%);
  transition: opacity 0.2s ease, transform 0.2s ease;
  pointer-events: none;
}

.color-dots-visible {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}

.close-btn-container {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
  opacity: 1;
  pointer-events: auto;
}

.close-btn-container .n-button {
  background: transparent !important;
  transition: none !important;
}

.close-btn-container .n-button:hover {
  background: rgba(0, 0, 0, 0.08) !important;
}

.dark .close-btn-container .n-button:hover {
  background: rgba(255, 255, 255, 0.12) !important;
}

.no-drag,
.no-drag * {
  -webkit-app-region: no-drag;
}

.editor-content {
  flex: 1;
  padding: 0 16px;
  overflow-y: auto;
  outline: none;
  font-size: 14px;
  line-height: 1.6;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', sans-serif;
  word-break: break-word;
}

.editor-content b,
.editor-content strong {
  font-weight: 800;
}

.editor-content ul,
.editor-content ol {
  padding-left: 1em;
  margin: 0;
  list-style-position: outside;
}

.editor-content ul {
  list-style-type: disc;
}

.editor-content ol {
  list-style-type: decimal;
}

.editor-content li {
  margin: 0;
}

/* 列表项中的图片垂直居中 */
.editor-content li img {
  vertical-align: middle;
}

.editor-content::-webkit-scrollbar {
  width: 4px;
}

.editor-content::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: 2px;
  transition: background 0.2s ease;
}

.dark .editor-content::-webkit-scrollbar-thumb {
  background: transparent;
}

.editor-content.editor-focused::-webkit-scrollbar-thumb {
  background: rgba(0, 0, 0, 0.15);
}

.dark .editor-content.editor-focused::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.15);
}

.editor-content:empty::before {
  content: attr(data-placeholder);
  opacity: 0.4;
  pointer-events: none;
}

.editor-content img,
.editor-image {
  max-width: 100%;
  border-radius: 4px;
  margin: 4px 0;
  cursor: pointer;
  transition: outline 0.15s ease;
}

.editor-content img.selected,
.editor-image.selected {
  outline: 2px solid #D97706;
  outline-offset: 2px;
}

.image-resize-handle {
  position: fixed;
  width: 12px;
  height: 12px;
  background: #D97706;
  border: 2px solid white;
  border-radius: 2px;
  cursor: nwse-resize;
  z-index: 100;
  box-shadow: 0 1px 3px rgba(0,0,0,0.3);
}

.editor-content .task-item {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 0;
  line-height: 1.6;
}

.editor-content .task-item img {
  vertical-align: middle;
}

.editor-content .task-item .task-text {
  flex: 1;
  min-width: 0;
  outline: none;
  line-height: 1.6;
  display: block;
  word-break: break-word;
}

/* 仿 Naive UI 的复选框，只作用于正文里的 task-item。
   类名与 Naive UI 的 .n-checkbox-box / .n-checkbox-icon 相同，而主窗口也会加载本组件的样式，
   少了 .editor-content 前缀就会覆盖主窗口卡片上真正的 n-checkbox。 */
.editor-content .n-checkbox-wrapper {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  width: 16px;
  height: 16px;
}

.editor-content .n-checkbox-input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.editor-content .n-checkbox-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: 1.5px solid #d9d9d9;
  border-radius: 3px;
  background: #fff;
  transition: all 0.2s ease;
}

.editor-content .n-checkbox-input:checked + .n-checkbox-box {
  background: #D97706;
  border-color: #D97706;
}

.editor-content .n-checkbox-input:hover + .n-checkbox-box {
  border-color: #D97706;
}

.editor-content .n-checkbox-input:focus-visible + .n-checkbox-box {
  box-shadow: 0 0 0 2px rgba(217, 119, 6, 0.2);
}

.editor-content .n-checkbox-icon {
  display: none;
  width: 8px;
  height: 8px;
}

.editor-content .n-checkbox-input:checked + .n-checkbox-box .n-checkbox-icon {
  display: block;
  background: white;
  clip-path: polygon(14% 44%, 0 65%, 43% 100%, 100% 16%, 80% 0%, 39% 68%);
}

.dark .editor-content .n-checkbox-box {
  border-color: #4a4a4a;
  background: #2a2a2a;
}

/* 自动识别的网址 / 邮箱 / 手机号高亮 */
.editor-content .auto-link {
  color: #2563EB;
  cursor: pointer;
  word-break: break-all;
  overflow-wrap: anywhere;
}

.editor-content .auto-link[data-type="url"],
.editor-content .auto-link[data-type="email"] {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.dark .editor-content .auto-link {
  color: #60A5FA;
}

.toolbar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 40px;
  display: flex;
  align-items: center;
  padding: 0 12px;
  gap: 6px;
  opacity: 0;
  transform: translateY(100%);
  transition: opacity 0.2s ease, transform 0.2s ease;
  pointer-events: none;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
  z-index: 10;
}

.editor-window.is-glass .toolbar {
  backdrop-filter: blur(32px);
  -webkit-backdrop-filter: blur(32px);
}

.dark .toolbar {
  border-top-color: rgb(255 255 255 / 0.1);
}

.toolbar-visible {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}

.toolbar-divider {
  width: 1px;
  height: 18px;
  background: rgba(0, 0, 0, 0.1);
  margin: 0 6px;
}

.dark .toolbar-divider {
  background: rgba(255, 255, 255, 0.1);
}
</style>
