# 继电保护刷题

离线优先的四模块学习 PWA，面向鸿蒙手机浏览器、iPad Safari 以及电脑 Chrome/Edge。

## 学习内容

| 模块 | 数量 | 交互 |
| --- | ---: | --- |
| 客观题闯关 | 189题：单选106、多选10、判断73 | 随机练习、即时判分、对错均展示完整解析、手动下一题、累计错题 |
| 客观题答案对照 | 全部189题 | 不答题，直接看正确答案、解析与课堂PPT依据，不写错题记录 |
| 填空题识记 | 39题、41个空 | 答案放回原空位并高亮，不判分 |
| 简答题背诵 | 32题 | 老师标准答案默认高亮，只背核心答案 |
| 公式速记 | 第20、21题两组 | 电流保护与距离保护分开速记，公式配适用条件、本题代入和易错点 |

内容由工作区上一级的五份 DOCX 解析文档和两份简答背诵文档提取，共260条学习内容。第一章第81至100题、第二章第1至10题的简答题，以两份简答背诵文档中的学习通后台标准答案为准，只保留核心答案；期中测验的两道简答题保留结构化公式与表格。选项顺序保持与原解析一致，随机化只作用于题目顺序。

公式速记模块依据期中测验第20、21题老师标准答案手工整理，两组内容分开显示，只用于查阅公式，不写入练习或错题记录。

课堂PPT目录中的五份PDF也已逐页索引。只有页面明确写出或图示支持答案结论时，才在解析下显示“PPT依据：第几章、第几页、小节、关键证据”。目前260条内容中有138条找到经核对的直接依据，其余题目保持原解析且不虚构页码。完整清单见 [`docs/ppt-coverage.md`](docs/ppt-coverage.md)。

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

`check:content` 需要五份解析 DOCX、`第一章概述简答题满分答案81-100题.docx`、`第二章电网的电流保护简答题满分答案.docx` 位于 `relay-quiz/` 的上一级目录，课堂PDF位于上一级的`PPT/`目录，并需要 Python 的 `python-docx` 与 `pypdf`。`npm run extract` 可重新生成`src/data/*.generated.json`和PPT覆盖报告；第一、二章简答题会优先读取两份纯背诵版DOCX。只运行已构建应用不需要Python、DOCX或PDF；公开仓库与PWA都不包含源PDF。

## 数据规则

- 客观题答错一次，该题累计做错次数加1；多选题漏选或多选只计一次。
- 客观题答对或答错后都停留在当前题，显示正确答案、完整解析、考点和PPT依据，必须手动点击“下一题”或“查看结果”。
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
  App.tsx           四模块界面与状态流转
  styles.css        响应式与无障碍样式
scripts/
  extract_content.py   DOCX → JSON 确定性提取
  build_ppt_references.py 课堂PDF逐页索引与证据校验
  ppt_mappings*.tsv   人工核对的直接依据映射
  generate_icons.mjs   PWA 图标生成
tests/                Vitest 单元与界面测试
e2e/                  Playwright 浏览器、离线与视口测试
```
