// Optional build-time accelerator. Never publish the installation token or user text.
import { sign } from 'node:crypto';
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

export async function buildIndex(source, env) {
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
      if (/^(?:blogs|moments)\/[a-z0-9][a-z0-9._-]*\/$/.test(title) &&
          Number.isSafeInteger(number) && number > 0 && typeof id === 'string' && id) {
        index[title] ??= {number, id};
      }
    }
    if (!pageInfo.hasNextPage) return index;
    cursor = pageInfo.endCursor;
    if (!cursor || seen.has(cursor)) throw new Error('Incomplete topic index');
    seen.add(cursor);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await buildIndex(await readFile('config.toml', 'utf8'), process.env);
    if (result) {
      const file = 'server/comments/index.json';
      await writeFile(file + '.tmp', JSON.stringify(result) + '\n');
      await rename(file + '.tmp', file);
      console.log('Indexed ' + Object.keys(result).length + ' public article discussions.');
    } else {
      console.log('Comments index skipped. Using runtime lookup.');
    }
  } catch {
    // Do not print upstream exceptions, request headers or credentials.
    console.warn('Comments index unavailable. Using runtime lookup.');
  }
}
