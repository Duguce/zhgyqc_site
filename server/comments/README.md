# 文章评论

博客与 Moments 共用原有的 GitHub Discussions 分类。主题标题取文章路径，例如 `blogs/2026-06-28-my-reading-list-2024-2025/`。保留末尾斜杠，避免改动已有标题。首次提交评论时才创建缺失的主题。

## 启用自定义评论区

1. [创建 GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)，主页填 `https://zhgyqc.site/`，用户授权的回调地址填 `https://zhgyqc.site/api/comments`。保留用户令牌过期设置。无需 Webhook。
2. 将仓库权限 **Discussions** 设为 **Read and write**，保留默认的 Metadata 读取权限。仅在 `Duguce/zhgyqc_site` 安装此应用。
3. 在 Vercel 项目的 Production 环境配置下表中的五个变量并重新部署。私钥和密钥仅供服务端使用，请勿放入 Hugo 配置、前端脚本或 Git。

| 变量 | 来源 |
| :--- | :--- |
| `COMMENTS_CLIENT_ID` | 应用设置中的 Client ID |
| `COMMENTS_CLIENT_SECRET` | 应用设置中生成的 Client secret |
| `COMMENTS_INSTALLATION_ID` | 该次安装的设置页地址末尾数字 |
| `COMMENTS_PRIVATE_KEY` | 应用私钥 PEM 全文，保留首尾行和换行 |
| `COMMENTS_SESSION_KEY` | 独立生成的 Fernet 密钥，所有实例使用相同值 |

在已安装 `requirements.txt` 的私有环境生成会话密钥。将输出直接保存到环境变量。

```sh
python3 -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'
```

## 评论的显示和管理

- 展开评论才读取讨论。纯文本、普通网址和提及无需加载 Markdown 解析器。预览和发表共用排版规则，支持标题、列表、任务、表格、引用、代码和部分 TeX 公式。原始 HTML 按文字显示，超过解析限制的内容保留原文。
- 选中正文后点击「引用到评论」或按 `Alt + Q`。引用保留代码和公式源码，点「查看原文」可返回原位置。选中评论中的一段文字可单独引用回复。原文或评论失效时会提示读者。
- 编辑器支持 `Ctrl` 或 `⌘` 配合 `B`、`I`、`K` 设置粗体、斜体和链接。列表按回车续写，空项再按回车退出。粘贴单独的 HTTPS 图片地址可还原为普通链接。
- GitHub 附件按需显示，其他站点的 HTTPS 图片由读者选择是否加载。代码高亮语言包和公式渲染器复用本站资源。评论中的公式不能定义宏或加载额外插件。
- 读者可编辑自己的评论，删除前需要确认。已有回复的评论在本站禁止删除。仓库所有者可以按 GitHub 授权隐藏和恢复评论、锁定和解锁讨论。管理操作会同步到 GitHub，锁定后本站只允许阅读和解锁。
- 编辑时服务端核对原版本，并在同一进程内串行处理同一条评论的修改。遇到冲突，刷新评论后可对照原文和草稿。旧页面需整页刷新一次。其他实例或 GitHub 网页仍可能在核对与写入之间修改原文。
- 管理操作只记录动作、HTTP 状态和随机请求编号。可用响应中的 `X-Comment-Request-ID` 定位记录。

## 索引与请求限制

Vercel 生产构建通过 `make build` 调用 `make index-comments`。脚本使用只读安装令牌，生成忽略提交的 `server/comments/index.json`。仅记录文章路径、讨论编号和节点 ID。普通本地构建无需凭据。索引缺失或记录失效时，服务端会分页查找同名讨论，查询不完整时不会创建新讨论。

生成索引时会与 Hugo 已发布文章比对，提示重复、格式异常及失去对应文章的讨论。尚未收到评论的文章可以没有讨论。

首屏最多 20 条主评论，每条先展示 3 条回复。可改变顺序、继续加载或用 `#comment-<ID>` 直达回复。仅匿名首屏合并相同请求，缓存 30 秒。写入后清除当前实例中该文的缓存。授权内容独立读取，API 响应禁止共享缓存。

| 每分钟限制 | 计数方式 | 次数 |
| :---: | :---: | :---: |
| 读取 / 发起登录 | IP | 60 / 10 |
| 发表与回复合计 / 编辑 | GitHub 账号 | 5 / 10 |
| 表情 / 管理操作 | GitHub 账号 | 30 / 10 |

限流、缓存和 60 秒内的重复发言检测作用于单个服务实例。跨实例防刷可在 Vercel 防火墙单独为 `/api/comments` 配置 IP 限流，避免拦截 GitHub 登录回调。

写入超时或响应丢失后，客户端只读核对一次，不会自动重发。无法确认时请先刷新评论核对结果。草稿保存在当前标签页，浏览器禁止存储时请在离开页面前复制草稿。

## 验证和回退

- 在正式域名打开[读书清单](https://zhgyqc.site/blogs/2026-06-28-my-reading-list-2024-2025/#giscus-comments)，核对[讨论 #7](https://github.com/Duguce/zhgyqc_site/discussions/7)。可在输入草稿后登录，确认返回原文且草稿仍在。登录不会自动发言。
- [用户授权](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)最长保持 8 小时，退出会清除本站会话。草稿仅保留在当前标签页。
- 如需停用，在 `config.toml` 的 `[params.giscus]` 下将 `native` 设为 `false` 并重新部署。静态子路径、缺少配置或首次加载失败时使用原有 Giscus。请保留 Giscus App 的仓库授权。如果 Giscus 也无法加载，读者可直接前往 GitHub 查看讨论。
- 在已安装依赖的环境运行 `make test`。浏览器回归使用 `tests/ui/check.mjs`，所有评论请求均由本地测试拦截。
