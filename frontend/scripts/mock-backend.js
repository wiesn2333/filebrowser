// Optional development mock backend for previewing the prototype without Go.
// Run with: bun run mock  (listens on 127.0.0.1:8080)
const PORT = Number(process.env.MOCK_PORT || 8080)
let currentUser = null

const tree = {
  '/': [
    { name: 'Documents', type: 'directory', size: 0, modified: '2026-12-28T10:00:00Z' },
    { name: 'Photos', type: 'directory', size: 0, modified: '2026-12-28T10:00:00Z' },
    { name: 'README.md', type: 'text/markdown', size: 1240, modified: '2026-12-28T10:00:00Z' },
    { name: 'notes.txt', type: 'text/plain', size: 340, modified: '2026-12-28T10:00:00Z' },
  ],
  '/Documents': [
    { name: 'Project Plan.md', type: 'text/markdown', size: 920, modified: '2026-12-28T10:00:00Z' },
    { name: 'Budget.txt', type: 'text/plain', size: 180, modified: '2026-12-27T10:00:00Z' },
  ],
  '/Photos': [],
}
const shares = {}
let shareSeq = 0
const extraFiles = {}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function segments(path) {
  return String(path || '/').split('/').filter(Boolean)
}

function normalizePath(path) {
  const parts = segments(path)
  return parts.length ? `/${parts.join('/')}` : '/'
}

function parentOf(path) {
  const parts = segments(path)
  parts.pop()
  return parts.length ? `/${parts.join('/')}` : '/'
}

function baseName(path) {
  return segments(path).pop() || ''
}

function listDir(dir) {
  return tree[dir] || []
}

function addEntry(path, entry) {
  const dir = parentOf(path)
  tree[dir] = tree[dir] || []
  tree[dir] = tree[dir].filter((item) => item.name !== entry.name)
  tree[dir].push(entry)
}

Bun.serve({
  port: PORT,
  hostname: '127.0.0.1',
  async fetch(req) {
    const url = new URL(req.url)
    const path = url.pathname

    if (path === '/api/auth/login' && req.method === 'POST') {
      const username = url.searchParams.get('username') || 'admin'
      currentUser = {
        username,
        permissions: { admin: true, share: true, api: true, realtime: true },
        scopes: [{ name: 'Main' }],
      }
      return json({}, 200)
    }
    if (path === '/api/auth/logout') {
      currentUser = null
      return json({}, 200)
    }
    if (path === '/api/users' && url.searchParams.get('username') === 'self') {
      if (!currentUser) return json({ message: 'unauthorized' }, 401)
      return json(currentUser)
    }
    if (!currentUser) return json({ message: 'unauthorized' }, 401)

    if (path === '/api/settings/sources') {
      return json({ Main: { name: 'Main', status: 'ready', used: 1024, total: 10240 } })
    }

    if (path === '/api/resources' && req.method === 'GET') {
      const resourcePath = normalizePath(url.searchParams.get('path') || '/')
      const source = url.searchParams.get('source') || 'Main'
      const wantsContent = url.searchParams.get('content') === 'true'
      const entries = tree[resourcePath]
      if (entries) {
        const folders = entries.filter((item) => item.type === 'directory').map((item) => ({
          ...item,
          path: `${resourcePath === '/' ? '' : resourcePath}/${item.name}`,
        }))
        const files = entries.filter((item) => item.type !== 'directory').map((item) => ({
          ...item,
          path: `${resourcePath === '/' ? '' : resourcePath}/${item.name}`,
        }))
        return json({
          type: 'directory',
          source,
          path: resourcePath,
          name: resourcePath === '/' ? source : baseName(resourcePath),
          folders,
          files,
        })
      }
      const name = baseName(resourcePath)
      const type = name.endsWith('.md') ? 'text/markdown' : 'text/plain'
      const data = {
        type,
        name,
        path: resourcePath,
        source,
        size: 120,
        modified: '2026-12-28T10:00:00Z',
      }
      if (wantsContent) {
        data.content = extraFiles[resourcePath] ?? `# ${name}\n\nPreview content from the development mock backend.`
      }
      return json(data)
    }

    if (path === '/api/resources' && req.method === 'POST') {
      const target = normalizePath(url.searchParams.get('path') || '/')
      const name = baseName(target)
      if (url.searchParams.get('isDir') === 'true') {
        addEntry(target, { name, type: 'directory', size: 0, modified: new Date().toISOString() })
        tree[target] = tree[target] || []
      } else {
        const body = await req.text()
        addEntry(target, { name, type: 'text/plain', size: body.length, modified: new Date().toISOString() })
        extraFiles[target] = body
      }
      return new Response('', { status: 200 })
    }

    if (path === '/api/resources/bulk' && req.method === 'DELETE') {
      const items = await req.json()
      for (const item of items || []) {
        const p = normalizePath(item.path)
        const parent = parentOf(p)
        tree[parent] = (tree[parent] || []).filter((entry) => entry.name !== baseName(p))
        delete tree[p]
      }
      return json({ succeeded: items })
    }

    if (path === '/api/resources' && req.method === 'PATCH') {
      const body = await req.json()
      for (const item of body.items || []) {
        const from = normalizePath(item.fromPath)
        const to = normalizePath(item.toPath)
        const parent = parentOf(from)
        const entry = (tree[parent] || []).find((e) => e.name === baseName(from))
        if (!entry) continue
        if (body.action === 'move') {
          tree[parent] = tree[parent].filter((e) => e.name !== baseName(from))
          addEntry(to, { ...entry, name: baseName(to) })
        } else {
          addEntry(to, { ...entry, name: baseName(to) })
        }
      }
      return json({ succeeded: body.items || [] })
    }

    if (path === '/api/tools/search') {
      const query = (url.searchParams.get('query') || '').toLowerCase()
      const results = []
      for (const [dir, entries] of Object.entries(tree)) {
        for (const entry of entries) {
          if (!entry.name.toLowerCase().includes(query)) continue
          results.push({
            ...entry,
            name: entry.name,
            path: `${dir === '/' ? '' : dir}/${entry.name}`,
            source: 'Main',
          })
        }
      }
      return json(results)
    }

    if (path === '/api/share' && req.method === 'POST') {
      const body = await req.json()
      shareSeq += 1
      const hash = `demo${shareSeq}`
      shares[hash] = { hash, ...body }
      return json(shares[hash])
    }
    if (path === '/api/share/list') return json(Object.values(shares))

    if (path === '/api/resources/download') {
      const filePath = url.searchParams.get('file') || '/'
      const name = baseName(filePath)
      const content = extraFiles[filePath] ?? `Mock download for ${name}`
      return new Response(content, { headers: { 'content-type': 'text/plain' } })
    }

    return json({ message: 'not found' }, 404)
  },
})

console.log(`Mock FileBrowser backend listening on http://127.0.0.1:${PORT}`)
