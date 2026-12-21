# 继电保护刷题

离线优先的三模块学习 PWA，面向鸿蒙手机浏览器、iPad Safari 以及电脑 Chrome/Edge。

## 学习内容

| 模块 | 数量 | 交互 |
| --- | ---: | --- |
| 客观题闯关 | 189题：单选106、多选10、判断73 | 随机练习、即时判分、累计错题 |
| 填空题识记 | 39题、41个空 | 答案放回原空位并高亮，不判分 |
| 简答题背诵 | 22题 | 参考答案默认高亮，提醒与补充可折叠 |

内容由工作区上一级的五份 DOCX 解析文档提取，共250条学习内容。期中测验的两道计算题不在本应用范围内。选项顺序保持与原解析一致，随机化只作用于题目顺序。

## 本地运行

需要 Node.js 24 和 npm。

```powershell
npm install
npm run dev
```

生产构建与本地预览：

```powershell
npm run build
npm run preview
```

`dist/` 是完整的静态部署产物。生产构建会生成 service worker、manifest 和可离线缓存的应用资源。

## 测试与内容校验

```powershell
npm run check:content   # 重新读取上级 DOCX，确认生成内容未过期
npm test                # 判分、随机抽题、存储、备份、内容与界面测试
npm run test:e2e        # Chrome 真浏览器、响应式与离线 PWA 测试
npm run verify          # 内容校验 + 单元/界面测试 + 生产构建
```

`check:content` 需要五份源 DOCX 位于 `relay-quiz/` 的上一级目录，并需要 Python 的 `python-docx`。`npm run extract` 可重新生成 `src/data/*.generated.json`。只运行已构建应用不需要 Python 或 DOCX。

## 数据规则

- 客观题答错一次，该题累计做错次数加1；多选题漏选或多选只计一次。
- 之后答对不会清除错题或减少次数；标记已掌握后再次答错，会自动恢复到待巩固。
- 错题、做错次数、掌握状态和未完成练习仅保存在当前设备的 IndexedDB 中，不上传云端。
- “错题本”可导出或导入版本化 JSON 备份。导入会先校验并确认，再替换本机记录。
- 浏览器清除站点数据会清空本机记录，重要记录请先导出备份。

## 安装到设备

- **鸿蒙手机**：用系统浏览器打开已部署的 HTTPS 地址，通过浏览器菜单“添加到桌面”。
- **iPad**：用 Safari 打开 HTTPS 地址，点分享按钮，选择“添加到主屏幕”。
- **电脑**：用 Chrome 或 Edge 打开后，使用地址栏或菜单中的“安装应用”。

首次成功加载会缓存全部内容，此后离线也能练习。更新内容后重新联网打开一次即可获取新版本。

## GitHub Pages

仓库已包含 `.github/workflows/deploy.yml`。在 GitHub 创建仓库并推送 `main` 分支，然后在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**。后续每次推送到 `main` 都会自动测试、构建并部署。

项目使用相对资源路径，可部署在 `https://<用户名>.github.io/<仓库名>/` 子路径。原始 DOCX 不属于应用运行所需文件，不需要上传到公开仓库。

## 目录

```text
src/
  data/             生成的客观题与识记内容 JSON
  lib/              判分、随机、备份、存储与类型
  App.tsx           三模块界面与状态流转
  styles.css        响应式与无障碍样式
scripts/
  extract_content.py   DOCX → JSON 确定性提取
  generate_icons.mjs   PWA 图标生成
tests/                Vitest 单元与界面测试
e2e/                  Playwright 浏览器、离线与视口测试
```
