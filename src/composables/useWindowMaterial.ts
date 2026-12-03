import { ref } from 'vue'
import { Effect, getCurrentWindow } from '@tauri-apps/api/window'
import { IS_WINDOWS } from './usePlatform'
import type { WindowMaterial } from '@/types'

export type ResolvedWindowMaterial = Exclude<WindowMaterial, 'auto'>

// 实际生效的材质（auto 已解析），设置面板据此回显选中项
export const appliedMaterial = ref<ResolvedWindowMaterial>('none')
// 云母仅 Windows 11 支持；Win10 用 UA-CH 的 platformVersion 判定（Win11 >= 13）
export const micaSupported = ref(true)

const appWindow = getCurrentWindow()

// @tauri-apps/api 的 Effect 枚举还没收录这两个值，Rust 端（tauri-utils）已支持
const EFFECT_MICA_DARK = 'micaDark' as unknown as Effect
const EFFECT_MICA_LIGHT = 'micaLight' as unknown as Effect

let micaSupportPromise: Promise<boolean> | null = null
// 连续切换时只让最后一次 apply 生效，避免慢的旧调用覆盖新结果
let applySeq = 0

async function detectMicaSupport(): Promise<boolean> {
  try {
    const uaData = (
      navigator as unknown as {
        userAgentData?: {
          getHighEntropyValues(keys: string[]): Promise<{ platformVersion?: string }>
        }
      }
    ).userAgentData
    if (!uaData) return true
    const { platformVersion } = await uaData.getHighEntropyValues(['platformVersion'])
    const major = parseInt(String(platformVersion ?? '').split('.')[0], 10)
    return Number.isFinite(major) ? major >= 13 : true
  } catch {
    return true
  }
}

export function initMicaSupport(): Promise<boolean> {
  if (!micaSupportPromise) {
    micaSupportPromise = detectMicaSupport().then((supported) => {
      micaSupported.value = supported
      return supported
    })
  }
  return micaSupportPromise
}

// 启动即探测，保证设置面板里的「云母」在 Win10 上始终是禁用态
if (IS_WINDOWS) void initMicaSupport()

export async function applyWindowMaterial(setting: WindowMaterial, dark: boolean): Promise<void> {
  if (!IS_WINDOWS) {
    appliedMaterial.value = 'none'
    return
  }
  const seq = ++applySeq

  let material: ResolvedWindowMaterial
  if (setting === 'auto') {
    // 默认材质：Win10 / Win11 统一用亚克力
    material = 'acrylic'
  } else {
    material = setting
  }
  if (seq !== applySeq) return

  try {
    if (material === 'none') {
      await appWindow.clearEffects()
    } else if (material === 'mica') {
      // 用 Dark/Light 变体跟随应用主题，而不是系统主题
      await appWindow.setEffects({
        effects: [dark ? EFFECT_MICA_DARK : EFFECT_MICA_LIGHT],
      })
    } else {
      // 亚克力着色跟随主题（仅 Win10 生效，Win11 用系统半透明 backdrop 忽略颜色）
      await appWindow.setEffects({
        effects: [Effect.Acrylic],
        color: dark ? [28, 25, 23, 180] : [255, 251, 235, 180],
      })
    }
    appliedMaterial.value = material
  } catch (e) {
    console.error('apply window material failed:', e)
    appliedMaterial.value = 'none'
  }
}
