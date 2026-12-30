import { extractDroppedEntries } from '../src/utils/dragEntries.js'

const BASE = (process.env.FB_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '')
const USERNAME = process.env.FB_USER || 'admin'
const PASSWORD = process.env.FB_PASS || 'testpass123'
let cookie = ''
let passed = 0

function assert(cond, message) {
  if (!cond) throw new Error(`FAIL: ${message}`)
  passed += 1
  console.log(`PASS ${message}`)
}

async function req(path, { method = 'GET', params = {}, body, headers = {}, raw = false } = {}) {
  const url = new URL(`${BASE}/api/${path}`)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }
  const opts = { method, headers: { ...headers } }
  if (cookie) opts.headers.Cookie = cookie
  if (body !== undefined) {
    if (raw || typeof body === 'string' || body instanceof Blob) opts.body = body
    else {
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(body)
    }
  }
  const res = await fetch(url, opts)
  const cookies = res.headers.getSetCookie?.() || []
  if (cookies.length) cookie = cookies.map((c) => c.split(';')[0]).join('; ')
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { res, data, status: res.status }
}

async function publicReq(path, { method = 'GET', params = {}, body, password = '', headers = {} } = {}) {
  const url = new URL(`${BASE}/public/api/${path}`)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }
  const opts = { method, headers: { ...headers } }
  if (password) opts.headers['X-SHARE-PASSWORD'] = encodeURIComponent(password)
  if (body !== undefined) {
    if (typeof body === 'string' || body instanceof Blob || body instanceof FormData) opts.body = body
    else { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body) }
  }
  const res = await fetch(url, opts)
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { res, data, status: res.status }
}

async function main() {
  const login = await req('auth/login', {
    method: 'POST',
    params: { username: USERNAME },
    headers: { 'X-Password': encodeURIComponent(PASSWORD) },
    raw: true,
    body: '',
  })
  assert(login.status === 200, 'admin login')

  const self = await req('users', { params: { username: 'self' } })
  const original = self.data
  const testSettings = {
    newFileTemplate: ['regression-template.txt'],
    showSelectMultiple: true,
    promptRightCloseButton: true,
    fileLoading: { ...(original.fileLoading || {}), clearAll: true },
  }
  const patch = await req('users', {
    method: 'PATCH',
    params: { username: USERNAME },
    body: { which: ['newFileTemplate', 'showSelectMultiple', 'promptRightCloseButton', 'fileLoading'], data: testSettings },
  })
  assert(patch.status === 204, 'PATCH newFileTemplate/showSelectMultiple/promptRightCloseButton/clearAll')
  const self2 = (await req('users', { params: { username: 'self' } })).data
  assert(JSON.stringify(self2.newFileTemplate) === JSON.stringify(testSettings.newFileTemplate), 'newFileTemplate persisted')
  assert(self2.showSelectMultiple === true && self2.promptRightCloseButton === true, 'boolean settings persisted')
  assert(self2.fileLoading?.clearAll === true, 'fileLoading.clearAll persisted')

  // Tree rename/delete backend operations
  const treeFile = '/regression-tree.txt'
  await req('resources', { method: 'PUT', params: { source: 'Test', path: treeFile }, raw: true, body: 'tree regression' })
  const rename = await req('resources', {
    method: 'PATCH',
    body: { items: [{ fromSource: 'Test', fromPath: '/regression-tree.txt', toSource: 'Test', toPath: '/regression-tree-renamed.txt' }], action: 'rename', overwrite: false, rename: false },
  })
  assert(rename.status === 200 && (rename.data?.failed || []).length === 0, 'file rename API')
  const renamedGet = await req('resources', { params: { source: 'Test', path: '/regression-tree-renamed.txt' } })
  assert(renamedGet.status === 200, 'renamed file exists')
  const del = await req('resources/bulk', { method: 'DELETE', body: [{ source: 'Test', path: '/regression-tree-renamed.txt' }] })
  assert(del.status === 200 && (del.data?.failed || []).length === 0, 'file delete API')
  const gone = await req('resources', { params: { source: 'Test', path: '/regression-tree-renamed.txt' } })
  assert(gone.status === 404, 'deleted file gone')

  // Recursive drag entries + nested upload path
  const fileEntry = (name, content) => ({ isFile: true, isDirectory: false, name, file(cb) { cb(new File([content], name)) } })
  const dirEntry = (name, children) => ({ isFile: false, isDirectory: true, name, createReader() { let sent = false; return { readEntries(cb) { if (sent) return cb([]); sent = true; cb(children) } } } })
  const rootEntry = dirEntry('reg-folder', [fileEntry('a.txt', 'A'), dirEntry('sub', [fileEntry('b.txt', 'BB')])])
  const extracted = await extractDroppedEntries({ items: [{ webkitGetAsEntry: () => rootEntry }], files: [] })
  assert(extracted.map((e) => e.name).join(',') === 'reg-folder/a.txt,reg-folder/sub/b.txt', 'recursive drag entry extraction')
  for (const entry of extracted) {
    const up = await req('resources', { method: 'POST', params: { source: 'Test', path: `/${entry.name}` }, raw: true, body: await entry.file.text() })
    assert(up.status === 200, `nested upload ${entry.name}`)
  }
  const nested = await req('resources', { params: { source: 'Test', path: '/reg-folder/sub' } })
  const nestedItems = [...(nested.data?.items || []), ...(nested.data?.files || []), ...(nested.data?.folders || [])]
  assert(nestedItems.some((item) => item.name === 'b.txt'), 'nested uploaded file exists')

  // Unarchive preview + actual extraction
  const mkExtract = await req('resources', { method: 'POST', params: { source: 'Test', path: '/reg-extract', isDir: 'true' }, raw: true, body: '' })
  assert(mkExtract.status === 200, 'create extraction destination')
  const preview = await req('resources/unarchive', { method: 'POST', body: { fromSource: 'Test', path: '/archive.zip', destination: '/', preview: true } })
  assert(preview.status === 200 && Array.isArray(preview.data?.candidates) && preview.data.candidates.length > 0, 'zip encoding preview')
  const unarchive = await req('resources/unarchive', { method: 'POST', body: { fromSource: 'Test', path: '/archive.zip', destination: '/reg-extract', filenameEncoding: preview.data.suggested || preview.data.candidates[0].encoding } })
  assert(unarchive.status === 200, 'unarchive extraction')
  const extractedFile = await req('resources', { params: { source: 'Test', path: '/reg-extract/hello.txt' } })
  assert(extractedFile.status === 200, 'extracted file exists')

  // Public share write + sidebar links update
  const shareCreate = await req('share', {
    method: 'POST',
    body: { path: '/', source: 'Test', expires: '', unit: 'hours', shareType: 'normal', title: 'Regression Share', allowCreate: true, allowModify: true, allowDelete: true, allowReplacements: true, maxBandwidth: 0, downloadsLimit: 0, showHidden: false, hash: '' },
  })
  assert(shareCreate.status === 200 && shareCreate.data?.hash, 'create public share')
  const hash = shareCreate.data.hash
  const mk = await publicReq('resources', { method: 'POST', params: { hash, path: '/reg-public-folder', isDir: 'true' }, body: '' })
  assert(mk.status === 200, 'public create folder')
  const up = await publicReq('resources', { method: 'POST', params: { hash, path: '/reg-public-folder/p.txt' }, body: 'public regression', headers: { 'Content-Type': 'text/plain' }, })
  assert(up.status === 200, 'public upload file')
  const ren = await publicReq('resources', { method: 'PATCH', params: { hash }, body: { items: [{ fromPath: '/reg-public-folder/p.txt', toPath: '/reg-public-folder/q.txt' }], action: 'rename', overwrite: false, rename: false } })
  assert(ren.status === 200, 'public rename file')
  const delPub = await publicReq('resources/bulk', { method: 'DELETE', params: { hash }, body: [{ source: '', path: '/reg-public-folder/q.txt' }] })
  assert(delPub.status === 200 && (delPub.data?.failed || []).length === 0, 'public delete file')
  const sidebarUpdate = await req('share', { method: 'POST', body: { hash, sidebarLinks: [{ name: 'Info', category: 'shareInfo', target: '#', icon: 'info' }, { name: 'Example', category: 'custom', target: 'https://example.com', icon: 'folder' }] } })
  assert(sidebarUpdate.status === 200, 'update share sidebar links')
  const shareInfo = await publicReq('share/info', { params: { hash } })
  assert(shareInfo.status === 200 && (shareInfo.data?.sidebarLinks || []).some((l) => l.name === 'Example'), 'public share sidebar links persisted')

  // Cleanup
  await req('share', { method: 'DELETE', params: { hash } })
  await req('resources/bulk', { method: 'DELETE', body: [
    { source: 'Test', path: '/reg-folder' },
    { source: 'Test', path: '/reg-extract' },
    { source: 'Test', path: '/reg-public-folder' },
  ] })
  await req('users', {
    method: 'PATCH',
    params: { username: USERNAME },
    body: {
      which: ['newFileTemplate', 'showSelectMultiple', 'promptRightCloseButton', 'fileLoading'],
      data: {
        newFileTemplate: original.newFileTemplate || [],
        showSelectMultiple: Boolean(original.showSelectMultiple),
        promptRightCloseButton: Boolean(original.promptRightCloseButton),
        fileLoading: original.fileLoading || {},
      },
    },
  })
  console.log(`ALL PASS (${passed} checks)`)
}

main().catch((err) => {
  console.error(err.stack || err)
  process.exit(1)
})
