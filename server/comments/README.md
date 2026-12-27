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

## 验证和回退

- 在正式域名打开[读书清单](https://zhgyqc.site/blogs/2026-06-28-my-reading-list-2024-2025/#giscus-comments)，核对[讨论 #7](https://github.com/Duguce/zhgyqc_site/discussions/7)。可在输入草稿后登录，确认返回原文且草稿仍在。登录不会自动发言。
- [用户授权](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)最长保持 8 小时，退出会清除本站会话。草稿仅保留在当前标签页。匿名读取缓存最长 30 秒，登录后独立读取。
- 如需停用，在 `config.toml` 的 `[params.giscus]` 下将 `native` 设为 `false` 并重新部署。静态子路径、缺少配置或首次加载失败时使用原有 Giscus。保留原有 Giscus App 的仓库授权。
- 在已安装依赖的环境运行 `make test`。浏览器回归使用 `tests/ui/check.mjs`，所有评论请求均由本地测试拦截。
