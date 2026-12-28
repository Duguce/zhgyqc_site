// Optional build-time accelerator. Never publish the installation token or user text.
import { execFileSync } from 'node:child_process';
import { sign } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const query = `
  query TopicIndex($repo: ID!, $category: ID!, $cursor: String) {
    node(id: $repo) {
      ... on Repository {
        isPrivate nameWithOwner
        discussions(first: 100, after: $cursor, categoryId: $category,
                    orderBy: {field: CREATED_AT, direction: ASC}) {
          pageInfo { hasNextPage endCursor }
          nodes { id title number }
        }
      }
    }
  }
`;

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

async function github(endpoint, token, body, signal) {
  const response = await fetch('https://api.github.com/' + endpoint, {
    method: 'POST', redirect: 'error', signal,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
      Accept: 'application/vnd.github+json', 'User-Agent': 'Qinglan-Comments-Index' },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error('GitHub unavailable');
  return response.json();
}

const articlePath = /^(?:blogs|moments)\/[a-z0-9][a-z0-9._-]*\/$/;

export async function buildIndex(source, env, issues = []) {
  const section = source.match(/^\s*\[params\.giscus\]([^[]*)/m)?.[1] || '';
  if (!/^\s*native\s*=\s*true\b/m.test(section) || /^\s*enabled\s*=\s*false\b/m.test(section)) return null;
  const field = name => section.match(new RegExp('^\\s*' + name + '\\s*=\\s*"([^"]+)"', 'm'))?.[1];
  const repo = field('repoId'), category = field('categoryId');
  const { COMMENTS_PRIVATE_KEY: key, COMMENTS_CLIENT_ID: client, COMMENTS_INSTALLATION_ID: installation } = env;
  if (!repo || !category || field('repo') !== 'Duguce/zhgyqc_site' || !key || !client ||
      !/^\d+$/.test(installation)) return null;

  const now = Math.floor(Date.now() / 1000);
  const input = encode({alg: 'RS256', typ: 'JWT'}) + '.' + encode({iat: now - 60, exp: now + 300, iss: client});
  const assertion = input + '.' + sign('RSA-SHA256', Buffer.from(input), key.replace(/\\n/g, '\n')).toString('base64url');
  const signal = AbortSignal.timeout(25000);
  const {token} = await github('app/installations/' + installation + '/access_tokens', assertion,
    { repositories: ['zhgyqc_site'], permissions: { discussions: 'read' } }, signal);
  if (!token) throw new Error('Missing token');
  const index = Object.create(null);
  let cursor = null;
  const seen = new Set();
  for (;;) {
    const {data, errors} = await github('graphql', token, {query, variables: {repo, category, cursor}}, signal);
    if (errors?.length || !data?.node || data.node.isPrivate !== false ||
        data.node.nameWithOwner !== 'Duguce/zhgyqc_site') throw new Error('Invalid topic index');
    const {pageInfo, nodes} = data.node.discussions;
    for (const {title, id, number} of nodes) {
      if (typeof title !== 'string' || !/^\s*\/?(?:blogs|moments)\//i.test(title)) continue;
      const validNumber = Number.isSafeInteger(number) && number > 0;
      if (!articlePath.test(title) || !validNumber || typeof id !== 'string' || !id) {
        issues.push({kind: 'invalid', number: validNumber ? number : null});
      } else if (index[title]) {
        issues.push({kind: 'duplicate', number, kept: index[title].number});
      } else {
        index[title] = {number, id};
      }
    }
    if (!pageInfo.hasNextPage) return index;
    cursor = pageInfo.endCursor;
    if (!cursor || seen.has(cursor)) throw new Error('Incomplete topic index');
    seen.add(cursor);
  }
}

function publishedArticles() {
  const hugo = process.env.HUGO || (existsSync('.cache/tools/hugo') ? '.cache/tools/hugo' : 'hugo');
  return execFileSync(hugo, ['list', 'published', '--renderToMemory'], {
    encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'],
    env: {PATH: process.env.PATH, HOME: process.env.HOME, HUGO_ENABLEGITINFO: 'false'}
  });
}

// Use Hugo's own publication dates and permalink rules. Read only the final
// three columns of each row so commas and quotes in article titles are harmless.
export function checkAssociations(index, issues, list = publishedArticles) {
  try {
    const csv = list();
    if (!/^[^\r\n]+,permalink,kind,section\r?\n/.test(csv)) throw Error('Unknown Hugo format');
    const published = new Set();
    for (const [, link] of csv.matchAll(/,(https?:\/\/[^,\r\n]+),page,(?:blogs|moments)\r?$/gm)) {
      const path = new URL(link).pathname.slice(1);
      if (articlePath.test(path)) published.add(path);
    }
    for (const [path, {number}] of Object.entries(index)) {
      if (!published.has(path)) issues.push({kind: 'orphan', number});
    }
    // A missing topic is normal until someone leaves the first comment.
    const missing = [...published].filter(path => !index[path]);
    console.log('Published articles without a discussion (may have no comments yet): ' + missing.length);
    if (missing.length) console.log(missing.join(' '));
  } catch {
    console.warn('Published article list unavailable. Skipping article comparison.');
  }
  // Only public discussion numbers, never untrusted GitHub titles or node IDs.
  for (const issue of issues) console.warn('Discussion index: ' + JSON.stringify(issue));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const issues = [];
    const result = await buildIndex(await readFile('config.toml', 'utf8'), process.env, issues);
    if (result) {
      const file = 'server/comments/index.json';
      await writeFile(file + '.tmp', JSON.stringify(result) + '\n');
      await rename(file + '.tmp', file);
      console.log('Indexed ' + Object.keys(result).length + ' public article discussions.');
      checkAssociations(result, issues);
    } else {
      console.log('Comments index skipped. Using runtime lookup.');
    }
  } catch {
    // Do not print upstream exceptions, request headers or credentials.
    console.warn('Comments index unavailable. Using runtime lookup.');
  }
}
