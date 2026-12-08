# 更新日志

> 本文件是 Release 发布说明的唯一来源：`.github/workflows/build.yml` 的 `release` 作业会抽取最上面一节（第一个 `## ` 到下一个 `## ` 之前）作为 GitHub Release 正文。
> 发版时请先在这里写好「本次更新升级内容」和「最低支持系统」，再打 `v*` 标签。

## v1.2.3 · 2026-12-08

### ✨ 本次更新升级内容

本版修复了窗口拖动「不跟手」的问题，功能界面不变。

- 🖱️ **修复高缩放屏幕拖动不跟手**：在显示缩放为 125% / 150% 的屏幕上（笔记本常见），拖动窗口时窗口只以光标 80% / 67% 的速度移动、越拖越落后。现在位移会按屏幕缩放正确换算成物理像素，窗口始终跟手。
- ⚡ **低配机器拖动更流畅**：拖动时同一时刻只保留一次窗口移动请求，光标最新位置覆盖排队中的旧位置；四核八线程等性能较低的机器上也不会因请求积压而越拖越滞后。
- 🖥️ **跨多显示器拖动不跳变**：在不同缩放比例的多显示器之间拖动时，以当前位置重设基准，不会出现跳变。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.2.3_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.2.3_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.2.3-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`；便签窗口恢复状态在同目录 `desktop_state.json`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

---

## v1.2.2 · 2026-12-06

### ✨ 本次更新升级内容

本版重做了便签编辑窗口的外观与贴边窄条，并修复了窄条悬停无法唤回便签的问题。

- 🧊 **便签窗口磨砂配色**：便签编辑窗口不再使用不透明底色，所有配色改为「便签色薄膜 + 背景磨砂」的亚克力观感。黄色、绿色、粉色等每一种配色都变成一层浓密的半透明色膜（56px 背景模糊），透出身后的桌面与窗口；窗口聚焦与失焦外观保持一致，不再出现失焦变灰的效果。
- 🪟 **毛玻璃便签保持原样**：颜色栏第一项「毛玻璃」维持原来的浅色磨砂效果不变。
- 📏 **贴边窄条更细更圆**：收起后露出的窄条由 10px 收窄为 6px 并带圆角，窄条底色与便签的磨砂配色一致。
- 🖱️ **修复窄条悬停不唤回**：窄条变细后，窗口调整大小的边缘把手会盖住窄条导致悬停无法唤出便签；现在收起状态下不再挂载调整把手。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.2.2_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.2.2_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.2.2-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`；便签窗口恢复状态在同目录 `desktop_state.json`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

---

## v1.2.1 · 2026-12-04

### ✨ 本次更新升级内容

本版修复了贴边收起的便签编辑后不会自动收回的问题，功能界面不变。

- 📌 **失焦自动贴边收起**：侧边收起的便签悬停展开并编辑后，点击别处 / 桌面（窗口失焦）现在会自动收回边缘窄条；之前鼠标移出时因正在编辑被抑制、失焦后又不会重试，便签会一直停留在展开态。
- 🖱️ **收起时机不受干扰**：编辑期间鼠标移出、或失焦后鼠标仍停留在便签上时不会误收；700ms 内移回便签会取消本次收起。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.2.1_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.2.1_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.2.1-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`；便签窗口恢复状态在同目录 `desktop_state.json`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

---

## v1.2.0 · 2026-12-03

### ✨ 本次更新升级内容

本版为主窗口带来了毛玻璃材质，并新增对应的外观设置。

- 🧊 **窗口材质**：设置-通用新增「窗口材质」，可选 关闭 / 亚克力 / 云母。Windows 10 与 Windows 11 默认亚克力——与开始菜单同款的实时模糊，透出身后桌面；云母为 Windows 11 原生材质（仅呈现壁纸晕染、不模糊桌面），Windows 10 上不可选。Windows 10 上拖动或缩放窗口时亚克力可能轻微掉帧，设置项内已加提示。
- 🪟 **材质下的一体化外观**：材质开启时标题栏与正文共用同一层半透明底色，透明度完全一致；窗口圆角改由系统 DWM 裁剪（Windows 11），修复材质模式下四角为直角、以及打开设置弹窗时主界面四角出现暗角的问题。
- 🗂️ **便签卡片毛玻璃**：材质开启时便签卡片同步改为玻璃质感——亚克力下透出模糊桌面，云母下通过压深底色与描边阴影保持与背景的清晰分界。
- 📐 **默认窗口尺寸**：主窗口默认宽度调整为「屏幕宽度的 20%，限制在 360–480 像素」，高度 600 不变；保存过窗口大小位置的用户不受影响。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.2.0_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.2.0_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.2.0-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`；便签窗口恢复状态在同目录 `desktop_state.json`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

---

## v1.1.6 · 2026-12-01

### ✨ 本次更新升级内容

本版修的是「贴边收起的便签重启后没有恢复收起状态」，功能界面不变。

- 🔁 **重启后恢复贴边收起态**：贴边收起的便签现在会把吸附边与收起状态写入数据库；应用重启（含开机自启）时会直接以窄条出现在原收起位置，不再先展开、也不再丢失收起态。
- 🖱️ **唤回与重新收起实时落库**：悬停唤回、移开重收、拖离边缘都会同步更新存档；关机 / 强杀打断收起动画也能在下次启动正确还原。
- ✋ **手动打开保持展开**：从主窗口点击打开的便签始终展开，存档的收起态留给下次启动。
- 🗄️ **存档约定收紧**：「脱离吸附」统一写为 NULL，避免残留无效吸附边导致误收起；显示器布局变化使存档失效时自动清除。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.1.6_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.1.6_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.1.6-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`；便签窗口恢复状态在同目录 `desktop_state.json`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

---

## v1.1.5 · 2026-11-27

### ✨ 本次更新升级内容

本版只调整边缘自动隐藏的触发判定，功能界面不变。

- 📌 **便签露出屏幕外也会自动收起**：以前只有窗口整体还在屏内、距边 24 逻辑像素以内才触发，把便签往屏幕外推出一部分再松手不会收起；现在只要窗口有任何一部分越出屏幕，不论越出多少，松手后都会吸附到该边并滑出，只留 10 逻辑像素窄条。
- 🖥️ **多显示器接缝不误触发**：横跨两台显示器接缝的便签，越出去的那截其实落在另一块屏上，不属于「出屏」，不会被误收起到接缝处。
- 🎯 **多边同时接近时取最近的边**：角落场景按绝对距离选择左 / 右 / 上三条边，判定更符合直觉。
- 📝 **PRD 更新至 v1.7**：补记高分辨率与多显示器评估（几何存档物理 / 逻辑像素混用的修复排入 v1.2），边缘隐藏触发条件同步为「屏内 24 逻辑像素或任意程度出屏」。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.1.5_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.1.5_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.1.5-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`；便签窗口恢复状态在同目录 `desktop_state.json`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

---

## v1.1.4 · 2026-11-20

### ✨ 本次更新升级内容

本版修的是「便签窗口没被恢复」，功能界面不变。

- 🔄 **便签窗口状态实时落盘**：以前只在托盘「退出应用」时记录当时开着的便签，直接关机 / 重启 / 断电 / 强杀都不会保存，导致下次开机一个都不恢复。现在每当打开或关闭一条便签窗口就立即写进状态文件，文件内容始终等于「此刻桌面上真正挂着的便签」，任何退出路径都能保住；旧版遗留的单值格式文件会在你第一次开 / 关便签时自动升级成新格式。
- 🖥️ **手动启动也恢复便签窗口**：双击图标或从开始菜单启动时，除了显示主窗口列表，也会一并把上次挂在桌面的便签窗口打开（开机自启仍只恢复便签、不弹主窗口）。删除便签、关掉某个便签窗后，恢复列表也会同步减掉，不会再去开已经不存在的便签。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.1.4_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.1.4_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.1.4-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`；便签窗口恢复状态在同目录 `desktop_state.json`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

---

## v1.1.3 · 2026-11-18

### ✨ 本次更新升级内容

- 🐛 **修复已删除便签的窗口重启后永远转圈**：开机自启恢复窗口时，如果便签在删除后未通过托盘正常退出（如直接关机/重启），恢复列表仍包含已删除便签的 ID，编辑窗口打开后找不到数据，加载转圈永远不消失且无法关闭。现在加载时检测到便签不存在会自动销毁窗口。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.1.3_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.1.3_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.1.3-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

---

## v1.1.2 · 2026-11-18

### ✨ 本次更新升级内容

本版是架构升级与质量收尾，不加新功能。

- 🪟 **独立窗口模型**：每条便签现在打开专属的编辑窗口（`editor-<id>`），可同时编辑多条便签。前端通过 `WebviewWindow` 创建窗口，避开 Rust 侧 `build()` 挂死问题。开机自启时恢复上次所有未关闭的便签窗口。
- 🗑️ **移除批量删除**：多选模式与卡片勾选框已移除，界面更简洁。单条删除仍保留二次确认。
- 🧹 **清理调试日志**：前端 19 处 `console.log` 全部移除，后端 3 处 `println!` 改为 `eprintln!`（仅记录错误）。
- 📝 **PRD v1.5 同步**：文档更新反映独立窗口模型、批量删除移除、质量收尾完成情况。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.1.2_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.1.2_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.1.2-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

---

## v1.1.1 · 2026-11-17

### ✨ 本次更新升级内容

本版是问题修复，不加新功能；Windows 与 Linux 各修一处，界面与功能均无变化。

- 🐛 **修复旧便签点开不显示**：编辑窗恢复上次位置时，如果存档坐标正好落在屏幕边缘 24px 内，这次恢复自身触发的「窗口移动」会被当成已经贴边，窗口立刻被收进屏幕外，只剩一条几乎看不见的把手——表现为「点旧便签没反应、新建便签正常」，且坐标存在本机库里，重启和重装都无效。现在打开便签会复位收起状态并抑制这一次自动收起（等你真正拖动标题栏后贴边收起照常生效），存档坐标先夹回当前显示器的可见区域，越出屏幕的坐标也不再被判定为贴边。
- 🟦 **Linux 取消客户端圆角**：deepin（X11 会话）上 WebKitGTK 取不到窗口层的透明通道，圆角外本该透明的一圈像素被涂成黑色方块，打开设置时遮罩还会让它更显眼。Linux 下改为整面矩形铺满窗口，圆角交给桌面合成器处理；Windows / macOS 的圆角与阴影不变。
- 📦 **安装包补上简介**：deb 的 `Description`、rpm 的 `Summary` 与 `%description` 之前是空的，deepin 应用安装器只显示 `(none)`。现在填上「轻量桌面便签应用」与三行功能说明。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.1.1_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.1.1_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.1.1-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🔲 窗口形状：Linux 下不绘制客户端圆角，主窗口与便签为直角矩形，若桌面环境开启全局圆角则由系统切角。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

## v1.1.0 · 2026-11-16

### ✨ 本次更新升级内容

本轮把 v1.0 之后规划的功能一次补齐，并修掉两个会直接影响使用的问题。

- 🔍 **便签内容搜索**：主窗口按标题与正文纯文本即时过滤，实时显示命中条数，`Esc` 收起。列表里的富文本会先剥掉标签与内嵌图片的 data URI，只比对看得见的文字。
- 🗑️ **批量删除**：卡片左上角勾选即进入多选，支持全选与取消，确认后一次删除多条。删除仍是彻底删除，不进回收站。
- 📌 **托盘菜单扩充**：新建便签、打开主窗口、开机自启动（勾选项）、退出应用。「开机自启动」勾选与设置里的开关读同一个系统状态，两边改动互相同步。
- 🌐 **中英文界面**：「设置 - 通用」新增语言下拉（跟随系统 / 简体中文 / English），切换后托盘菜单与欢迎便签同步换语言；NSIS 安装界面在简体中文之外增加 English。
- ⌨️ **编辑窗快捷键**：新增 `Ctrl+S` 立即保存（等待写入结果）、`Ctrl+W` 关闭当前编辑窗，并新增「设置 - 快捷键」页签列出自定义快捷键。置顶不做快捷键——`Ctrl+Shift+P` 与系统打印窗口重叠，只保留标题栏按钮。
- 🎨 **图标全量更换**：桌面快捷方式、安装包与托盘图标统一换成新图标。
- 🐛 **修复多选勾选框的钩画成小方块**：编辑窗正文里仿 Naive UI 的复选框样式没有加作用域，类名与 Naive UI 真组件相同，泄漏进主窗口后把勾选图标压成 8×8 并偏到左上角，现在只在正文作用域内生效。
- 🐛 **修复欢迎便签不随语言更新**：用于识别旧文案的历史常量取的是更早一版文本，与实际发布出去的并不一致，导致语言切换与文案升级对老数据一条都没生效。
- 🧪 **新增单元测试**：`cargo test` 共 5 项，覆盖 `update_note` 单行读取、兜底文件路径、欢迎便签原地刷新只改未被用户编辑过的那条。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.1.0_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 / English |
| `Memo_1.1.0_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.1.0-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator-gtk3`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🧊 Linux 无毛玻璃主题，颜色栏从第一个实色（经典黄）开始，且不提供边缘自动隐藏，原因见 v1.0.2 说明。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

## v1.0.2 · 2026-11-15

### ✨ 本次更新升级内容

本版是根据 deepin 23/25 实测反馈做的 Linux 修复，Windows 端功能与界面均无改动。

- 🧊 **Linux 取消毛玻璃主题**：颜色栏不再出现玻璃色圆点，新建便签默认使用颜色栏第一个实色（经典黄），已有的玻璃便签在 Linux 上也按第一个实色渲染。原因是 WebKitGTK 在透明窗口里合成 `backdrop-filter` 会采到不透明白底——工具栏与颜色栏浮出近白色块，且每次聚焦 / 失焦重绘后整窗越来越白。
- 🟦 **顺带消失的浮层白块**：编辑窗置顶 / 关闭按钮 hover 时出现的浅色底块，随窗口改为整面不透明而不再出现。
- 📐 **Linux 关闭边缘自动隐藏**：deepin 的合成器会把程序化移动夹回屏幕内，窗口贴边后只露出把手条、本体仍停在原地，因此该功能在 Linux 上停用，设置面板同步隐藏这个开关（Windows 不受影响）。
- 🍎 本版本仍不提供 macOS 安装包，兼容性评估记录在 PRD §2.4。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.0.2_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 |
| `Memo_1.0.2_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.0.2-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator3.so.1`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows 左键直接打开主窗口。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

## v1.0.1 · 2026-11-15

### ✨ 本次更新升级内容

本版只调整打包与发布链路，应用功能与 v1.0.0 完全一致（`src/` 与 `src-tauri/src/` 无代码改动）。

- 📦 **新增 Linux 安装包**：一次构建同时产出 `.deb` 与 `.rpm`，v1.0.0 只发布了 Windows 安装包。
- 🧩 **CI 合并为单一工作流**：`build.yml` 一个文件同时构建 Windows 与 Linux，并汇总发布到同一个 Release。
- 🧱 **固定 Linux 构建基线**：改用 Ubuntu 22.04 容器构建，二进制 glibc 下限锁定 2.35，让包能装进 Ubuntu 22.04 / Debian 12。
- 📝 **发布说明改为人工撰写**：Release 正文取自本文件最上面一节，不再使用自动生成。
- 🍎 **macOS 兼容性评估**：结论写入 PRD §2.4，CI 中预留构建位；本版本仍不提供 macOS 安装包。

### 💻 最低支持系统

| 安装包 | 适用系统 | 最低版本 | 依赖与说明 |
|--------|----------|----------|-----------|
| `Memo_1.0.1_x64-setup.exe` | Windows | **Windows 10 build 1809 及以上**（含 Windows 11） | 需 WebView2 Runtime（Win10 1803+ 随系统更新预装，Win11 自带）；安装器为 perMachine，需要管理员权限，界面语言简体中文 |
| `Memo_1.0.1_amd64.deb` | Debian / Ubuntu 系 | **Ubuntu 22.04、Debian 12 及以上** | 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0`、`libayatana-appindicator3-1`；已在 Ubuntu 24.04 与 26.04 核对依赖可解析（`libgtk-3-0` 由 `libgtk-3-0t64` 提供）。Deepin / UOS / Kylin 若只带 WebKitGTK 4.0 则装不上 |
| `Memo-1.0.1-1.x86_64.rpm` | Fedora / RHEL / openSUSE 系 | **Fedora 38 及以上**（RHEL 9 系需系统自带 `webkit2gtk4.1`） | 依赖 `libwebkit2gtk-4.1.so.0`、`libgtk-3.so.0`、`libayatana-appindicator3.so.1`；已在 Fedora 45 核对由 `webkit2gtk4.1`、`gtk3`、`libayatana-appindicator-gtk3` 提供 |

Linux 补充说明：

- 🖥️ 桌面环境：KDE / XFCE 托盘直接可用；**GNOME（Ubuntu 默认桌面）需要安装 AppIndicator 扩展**才能看到托盘图标。
- 🖱️ 托盘交互：Linux 下左键点击图标会弹出菜单（appindicator 的限制），从菜单里选「打开Memo」；Windows / macOS 左键直接打开主窗口。
- 🗂️ 数据文件位置：Windows `%APPDATA%\com.memo.app\memo.db`，Linux `~/.local/share/com.memo.app/memo.db`。目前是**明文 SQLite**，同一登录账户下的进程可直接读取。

## v1.0.0 · 2026-11-11

### ✨ 本次更新升级内容

- 🔒 **自动保存不再静默丢内容**：写入改为串行队列，失败时编辑窗顶部常驻红色提示条并给出原因；后台按 2s→30s 指数退避自动重试；连续失败时把正文兜底落盘到恢复文件，重新打开便签自动回填并显示蓝色提示条。关闭窗口、切换便签、隐藏窗口都会等待保存真正完成。
- ⚡ **保存链路提速**：`update_note` 由「更新后重读全表再挑一行」改为按 id 读单行，便签越多保存越快，并补了单元测试。
- 🧹 **删除即彻底删除**（v0.9.4 起）：移除软删除与回收站概念，被删内容不再以明文留在库里。

> 本版本只发布了 Windows 安装包，Linux 包由 v1.0.1 恢复。

## v0.9.4 · 2026-11-11

- 🗑️ 便签改为彻底物理删除，移除回收站与软删除流程。

## v0.9.3 · 2026-11-11

- ↔️ 恢复无边框窗口的边缘/四角拖拽调整大小（改为 JS 热区驱动 `startResizeDragging`）。
- 🔲 修复编辑窗口在 Windows 10 上的圆角与实线边框；边缘隐藏的把手条颜色改为跟随便签配色。

## v0.9.2 · 2026-11-09

- 🔲 修复主窗口在 Windows 10 上的直角边框（开启透明、关闭系统阴影）。
- ⚠️ 构建目标收缩为仅 Windows，移除 Linux CI（该决定已由 v1.0.0 撤销）。

## v0.9.1 · 2026-11-08

- 🎨 修复编辑窗口毛玻璃与纯色配色切换时内容跳动。

## v0.9.0 · 2026-11-07

- 🪟 移除原生标题栏行为，屏蔽右键菜单，新建便签后自动打开编辑窗口。

## v0.8.x · 2026-11-06 ~ 11-07

- 🐧 Linux（deepin）适配：禁用 WebKitGTK DMABUF 渲染器解决窗口白屏，修复 4 处 UI 问题。
- 🚀 启动加载动画、移除阻塞渲染的远程字体；安装包中文化与自定义图标；单实例限制；八色调色板与编辑改动实时同步主列表。
