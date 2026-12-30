async function walkEntry(entry, prefix, out) {
  if (!entry) return
  const name = prefix ? `${prefix}/${entry.name}` : entry.name
  if (entry.isFile) {
    await new Promise((resolve) => {
      entry.file((file) => {
        out.push({ file, name })
        resolve()
      }, () => resolve())
    })
    return
  }
  if (entry.isDirectory) {
    const reader = entry.createReader()
    const children = []
    const readBatch = () => new Promise((resolve) => {
      reader.readEntries((entries) => {
        if (!entries.length) {
          resolve()
          return
        }
        children.push(...entries)
        resolve(readBatch())
      }, () => resolve())
    })
    await readBatch()
    for (const child of children) {
      await walkEntry(child, name, out)
    }
  }
}

export async function extractDroppedEntries(dataTransfer) {
  const out = []
  const items = Array.from(dataTransfer?.items || [])
  const entries = items.map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null)).filter(Boolean)
  if (entries.length) {
    for (const entry of entries) await walkEntry(entry, '', out)
    if (out.length) return out
  }
  return Array.from(dataTransfer?.files || []).map((file) => ({ file, name: file.name }))
}
