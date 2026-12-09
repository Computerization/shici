# 拾词 · Shici

一款面向英语学习的极简本地单词本与复习工具，支持离线英汉查词、截图/图片 OCR 识词、词书计划、FSRS 遗忘曲线复习与考词练习。

- **在线访问（GitHub Pages）**：https://computerization.github.io/shici/

## 主要功能

- **离线英汉查词**：内置分片压缩词典，支持原形还原、音标与朗读、自定义助记、初学联想图与历史记录；任意页面按 `/` 键可快速聚焦查词。
- **截图与图片 OCR 识词**：支持 `Ctrl+V` / `⌘V` 直接粘贴截图、拖拽或选择图片，离线调用 Tesseract.js 识别英文并优先提取高亮或下划线标记词。
- **生词簿与错误分档**：按累计答错次数自动分档筛选，支持自定义释义、可接受同义答案与个人助记。
- **词书计划**：内置 SAT 高频词汇，支持导入 PDF / TXT / CSV 词表并按学习周期均匀拆分到每日任务。
- **今日学习与 FSRS 遗忘曲线**：基于 FSRS 算法动态安排复习时间，实时绘制单词记忆衰退曲线，支持纯学模式、每日打卡与 JSON 备份导出/导入。
- **Claude 风格极简界面**：无卡片扁平分区设计，内置 **Claude 炭夜（深色）** 与 **Claude 暖纸（浅色）** 一键切换，另含深海石板、暮色烟紫主题及积分头像装扮。

## 本地运行

需要 Node.js 18+：

```bash
# 启动本地静态服务（默认 http://127.0.0.1:4173）
node server.cjs

# 或双击 Windows 启动脚本
打开拾词.cmd
```

### Electron 桌面端

```bash
# 运行桌面版
npm run desktop

# 打包 Windows NSIS 安装包
npm run build:windows
```

## 目录结构

```text
dist/client/            前端静态站点（GitHub Pages 部署目录）
  ├── index.html        应用入口
  ├── style.css         Claude 风格双主题样式
  ├── app.js            主路由、查词、生词簿、考词交互
  ├── study.js          今日学习与 FSRS 记忆曲线
  ├── library.js        词书计划与刷词界面
  ├── scan.js           图片高亮/下划线检测与 OCR 识词
  ├── words.js          离线词典查询与同义判分
  ├── appearance.js     主题与头像装扮系统
  ├── assets/           字体、FSRS、OCR、PDF.js 及内置词书资源
  └── dictionary/       分片压缩的离线英汉词典
desktop/                Electron 桌面端主进程与图标
server.cjs              本地零依赖静态服务器
worker/                 可选 Cloudflare Workers 云端同步接口
.github/workflows/      GitHub Pages 自动部署工作流
```

## GitHub Pages 部署

仓库已内置 [deploy-pages.yml](.github/workflows/deploy-pages.yml)，每次推送至 `main` 分支会自动将 `dist/client` 部署至 GitHub Pages。
如首次启用，请在仓库的 **Settings → Pages → Build and deployment → Source** 中选择 **GitHub Actions**。

## 致谢与开源协议

- 项目代码基于 [MIT License](LICENSE) 开源。
- 第三方组件与词典资源（均保留原始许可文件于 `dist/client/assets/`）：
  - [ECDICT](https://github.com/skywind3000/ECDICT) (MIT)
  - [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT)
  - [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0)
  - [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0)
