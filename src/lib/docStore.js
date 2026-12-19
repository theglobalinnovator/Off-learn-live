const DB_NAME = 'offlearn_docs_db'
const DB_VERSION = 1
const STORE_NAME = 'documents'

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export function chunkDocumentText(text = '', chunkSize = 700, overlap = 100) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const chunks = []
  let start = 0
  let index = 0

  while (start < clean.length) {
    const end = Math.min(clean.length, start + chunkSize)
    const slice = clean.slice(start, end).trim()
    if (slice) {
      chunks.push({ index, text: slice })
      index += 1
    }
    if (end >= clean.length) break
    start = Math.max(0, end - overlap)
  }
  return chunks
}

async function extractPdfBytes(arrayBuffer) {
  try {
    const pdfjsLib = await import('pdfjs-dist')
    if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url
        ).toString()
      } catch {
        // Fallback if bundler does not resolve worker URL
      }
    }

    const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
    const pages = []

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const content = await page.getTextContent()
      const pageText = content.items.map((item) => item.str || '').join(' ')
      pages.push(`[Page ${p}] ${pageText}`)
    }
    return pages.join('\n').trim()
  } catch (err) {
    console.warn('PDF text extraction failed:', err)
    return ''
  }
}

async function putRecord(record) {
  const db = await openDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  return record
}

export async function ingestUploadedFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  let extractedText = ''

  if (ext === 'pdf' || file.type === 'application/pdf') {
    extractedText = await extractPdfBytes(await file.arrayBuffer())
  } else {
    extractedText = await file.text()
  }

  const chunks = chunkDocumentText(extractedText)
  return putRecord({
    id: `${file.name}-${file.size}-${file.lastModified}`,
    name: file.name,
    size: file.size,
    type: file.type || ext,
    updatedAt: Date.now(),
    extractedText,
    chunks,
    hasSelectableText: chunks.length > 0,
  })
}

/**
 * Auto-indexes the document currently open in the viewer without forcing a re-upload.
 * Accepts: { id, name, type, file?, blob?, url?, text? }
 */
export async function ingestDocumentSource(source) {
  if (!source) return null

  if (source.file instanceof File) {
    return ingestUploadedFile(source.file)
  }

  const name = source.name || source.title || 'document.pdf'
  const id = source.id || `viewer-${name}`
  const ext = (name.split('.').pop() || '').toLowerCase()
  let extractedText = typeof source.text === 'string' ? source.text : ''

  if (!extractedText) {
    const blob =
      source.blob instanceof Blob
        ? source.blob
        : source.url
          ? await (await fetch(source.url)).blob()
          : null

    if (blob) {
      if (ext === 'pdf' || blob.type === 'application/pdf') {
        extractedText = await extractPdfBytes(await blob.arrayBuffer())
      } else {
        extractedText = await blob.text()
      }
    }
  }

  const chunks = chunkDocumentText(extractedText)
  return putRecord({
    id,
    name,
    size: source.size || extractedText.length,
    type: source.type || ext,
    updatedAt: Date.now(),
    extractedText,
    chunks,
    hasSelectableText: chunks.length > 0,
  })
}

export async function listStoredDocuments() {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).getAll()
    req.onsuccess = () => {
      const rows = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      resolve(rows)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function deleteStoredDocument(docId) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(docId)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export function retrieveRelevantChunks(docs = [], query = '', maxChunks = 3) {
  const terms = String(query || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2)

  const scored = []
  for (const doc of docs) {
    const chunks = doc?.chunks || []
    for (const ch of chunks) {
      const lower = ch.text.toLowerCase()
      let score = 0
      for (const term of terms) {
        if (lower.includes(term)) score += 1
      }
      if (score > 0) {
        scored.push({
          docId: doc.id,
          docName: doc.name,
          chunkIndex: ch.index,
          text: ch.text,
          score,
        })
      }
    }
  }

  if (scored.length === 0) {
    for (const doc of docs) {
      const first = (doc?.chunks || [])[0]
      if (first) {
        scored.push({
          docId: doc.id,
          docName: doc.name,
          chunkIndex: first.index,
          text: first.text,
          score: 0,
        })
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.chunkIndex - b.chunkIndex)
  return scored.slice(0, maxChunks)
}