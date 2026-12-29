<h1 align="center">Article comments</h1>

<p align="center">
  Blog posts and Moments share the <strong>General</strong> category in GitHub Discussions.
</p>

<p align="center">
  <a href="../../config.toml">Settings</a> ·
  <a href="../../api/comments.py">API</a> ·
  <a href="https://github.com/Duguce/zhgyqc_site/discussions/7">Discussion #7</a>
</p>

## Set up the GitHub App

[Register a GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app) with `https://zhgyqc.site/` as the homepage and `https://zhgyqc.site/api/comments` as the callback URL.

1. Keep user token expiration on and webhooks off.
2. Set **Discussions** to **Read and write** and leave **Metadata** read-only.
3. Install the app only on `Duguce/zhgyqc_site`.

In [config.toml](../../config.toml), keep `native = true` and `mapping = "pathname"` under `[params.giscus]`.

## Configure Vercel

Set these five variables in **Production**, then redeploy. Keep secrets out of Git, Hugo settings and browser scripts.

<div align="center">

| Variable | Value |
| :---: | :---: |
| <code>COMMENTS_<wbr>CLIENT_ID</code> | Client ID from app settings |
| <code>COMMENTS_<wbr>CLIENT_SECRET</code> | Secret generated in app settings |
| <code>COMMENTS_<wbr>INSTALLATION_ID</code> | Last number in the installation settings URL |
| <code>COMMENTS_<wbr>PRIVATE_KEY</code> | Full PEM file, including line breaks |
| <code>COMMENTS_<wbr>SESSION_KEY</code> | One Fernet key for all instances |

</div>

<details>
<summary><strong>Variable names and session key</strong></summary>

```dotenv
COMMENTS_CLIENT_ID=
COMMENTS_CLIENT_SECRET=
COMMENTS_INSTALLATION_ID=
COMMENTS_PRIVATE_KEY=
COMMENTS_SESSION_KEY=
```

Keep the `BEGIN` and `END` lines of the private key. Generate a separate session key in a private environment with [requirements.txt](../../requirements.txt) installed. Save the output directly as `COMMENTS_SESSION_KEY`.

```sh
python3 - <<'PY'
import cryptography.fernet as f
key = f.Fernet.generate_key()
print(key.decode())
PY
```

</details>

## Verify the setup

- **Local tests** — Install dependencies and run `make test` from the repository root. The [browser tests](../../tests/ui/check.mjs) intercept comment requests locally.
- **Live check** — Compare the [reading list](https://zhgyqc.site/blogs/2026-06-28-my-reading-list-2024-2025/#giscus-comments) with [Discussion #7](https://github.com/Duguce/zhgyqc_site/discussions/7). Write a draft and sign in. You should return to the article with the draft intact and unpublished.
- **Sessions** — [GitHub sign-in](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) lasts up to eight hours. Signing out clears the site session.

<details>
<summary><strong>Switch back to Giscus</strong></summary>

Set `native = false` under `[params.giscus]` and redeploy. Keep the Giscus app installed.

The site also uses Giscus when hosted under a subpath, when settings are missing or when the first load fails. If Giscus fails too, readers can open the discussion on GitHub.

</details>

## How comments work

<details>
<summary><strong>Reading, formatting and quotes</strong></summary>

The discussion loads when the reader opens the comments. The first page shows up to 20 comments and three replies per comment. Readers can change the sort order, load more or jump to a reply with `#comment-<ID>`.

- **Quotes** — Select article text and choose **Quote in comment** or press `Alt+Q`. Quotes preserve code and TeX source. **View passage** returns to the original text. To quote part of a comment, select it and choose **Quote reply**. Readers see a message if the source is gone.
- **Shortcuts** — Hold `Ctrl` or `Cmd` and press `B` for bold, `I` for italics or `K` for a link. Press `Enter` to continue a list. Press it on an empty item to end the list.
- **Markdown** — Previews and published comments both support headings, lists, checkboxes, tables, quotes, code and a subset of TeX. Plain text, URLs and mentions skip the parser. Raw HTML and content beyond parser limits appear as text.
- **Images** — GitHub attachments load on demand. Readers choose whether to load other HTTPS images. A pasted HTTPS image URL can be turned back into a link.
- **Code and math** — Comments reuse the site's syntax highlighting and math renderer. Formulas cannot define macros or load extensions.

</details>

<details>
<summary><strong>Drafts, edits and moderation</strong></summary>

- **Drafts** stay in the current tab. If the browser blocks storage, copy your draft before leaving.
- **Uncertain results** — After a timeout or lost response, the client checks once without resending the change. If the result is still unclear, refresh the comments before trying again.
- **Edits** — Authors can edit their own comments. If the text has changed, refresh the comments and compare your draft with the latest version. Reload older pages once to enable version checks.
- **Concurrent edits** — Each worker checks the original version and processes edits to the same comment one at a time. An edit from another worker or the GitHub website can still arrive between the check and the update.
- **Deletion** — The author or repository owner can delete a comment after confirmation if GitHub allows it and the comment has no replies.
- **Moderation** — With GitHub permission, the owner can hide or restore comments and lock or unlock discussions. Changes sync to GitHub. A locked discussion allows only reading and unlocking.
- **Moderation logs** contain only the action, HTTP status and a random request ID. Match a response to its log entry using `X-Comment-Request-ID`.

</details>

<details>
<summary><strong>Discussion titles, indexing and caching</strong></summary>

Each discussion title matches the article path, including the trailing slash. Keep existing titles such as `blogs/2026-06-28-my-reading-list-2024-2025/` unchanged. The first comment creates the discussion if needed.

On Vercel production builds, `make build` runs `make index-comments`. The [indexer](../../scripts/site/comments-index.mjs) uses a read-only installation token and writes only article paths, discussion numbers and node IDs to `server/comments/index.json`. Git ignores this file. Local builds need no credentials.

The indexer checks discussions against published Hugo articles and flags duplicate titles, malformed paths and discussions without a matching article. Articles without comments need no discussion. If an entry is missing or stale, the server searches GitHub page by page. An incomplete search never creates a discussion.

Only identical anonymous requests for the first page share a fetch and a 30-second cache. A write clears that article’s cache on the current worker. Signed-in readers get separate results. API responses use `Cache-Control: private, no-store`.

</details>

## Rate limits

Each worker counts requests over the last 60 seconds. Comments and replies share one limit.

<div align="center">

| Action | Scope | Per minute |
| :---: | :---: | :---: |
| Read | IP address | 60 |
| Start sign-in | IP address | 10 |
| Comment or reply | GitHub account | 5 |
| Edit | GitHub account | 10 |
| React | GitHub account | 30 |
| Moderate or delete | GitHub account | 10 |

</div>

Rate limits, caching and the 60-second duplicate check apply to one worker at a time. For a shared IP limit across workers, configure Vercel Firewall for `/api/comments` and exclude the GitHub sign-in callback.
