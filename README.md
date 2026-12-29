# 陈文戈 · 网页作品
主页：https://rcswex.github.io/

- 未来汉语：2050年中文推演：`/chinese2050/`，独立仓库 [chinese2050](https://github.com/rcswex/chinese2050)
- 未来汉语＋：`/chinese2080/`，独立仓库 [chinese2080](https://github.com/rcswex/chinese2080)
- 字素编舞器 v2.2.0：`/choreographer/`
- HEXCLOCK · 进制时钟：`/hexclock/`
- PSACLOCK · 北落师门历：`/psaclock/`
- TRISCLOCK · 宇宙标准时：`/trisclock/`
- 陈氏自然音集 · 实时作曲工作台：`/diatonic/`

三个时钟由作者提供的独立 HTML 发布。HEXCLOCK、TRISCLOCK 的发布副本补充页面元数据与窄屏适配，原有时钟算法保留。
钢琴为浏览器内运行的静态版本，保留十个风格预设、音集研究、自由织体、拟人化和智能踏板，无需登录或外接 MIDI 设备。

## 维护
字素编舞器为静态网页，默认数学单核无需服务端。用户主动连接个人API时，服务必须支持来自 `https://rcswex.github.io` 的跨域请求；密钥仅驻留当前会话，不提供共享密钥或本站代理。作品通过工程文件保存，本机恢复不等于云同步。

从研究包同步字素编舞器：`python scripts/sync-choreographer.py --source 研究包目录 --report-dir 研究包目录/临时文件/网站发布`。仅发布运行所需32个文件；网站指南调整入口和历史说明，核心算法保留原字节。不要上传研究过程、个人作品、桌面二进制或整个研究包。

需要 Node.js >= 22.13。安装依赖后执行：
```
npm ci
npm run typecheck
npm run build
```
修改钢琴源码 `src/diatonic/` 后重新构建，并一并提交生成的 `diatonic/`。GitHub Pages 从 main 分支根目录发布，`.nojekyll` 让页面直接按静态文件提供。主页和三个时钟可以直接编辑对应的 HTML。

## 钢琴采样署名
Salamander Grand Piano，Alexander Holm，CC BY 3.0。使用 Tone Piano 项目提供的 v4 / v9 / v14 MP3 采样，网页作重采样、力度、包络和混响处理。采样来自上游 HTTPS，未打包进本仓库。
- https://github.com/Tonejs/audio/blob/master/salamander/README
- https://github.com/tambien/Piano
- https://creativecommons.org/licenses/by/3.0/

首次点击演奏需要联网加载约 16.6 MB 采样。浏览器后台冻结、休眠会影响连续播放。
