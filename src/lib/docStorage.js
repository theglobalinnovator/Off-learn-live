const DB_NAME = 'offlearn_docs_db_v1'
const STORE_NAME = 'documents'

function openDocsDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('username', 'username', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function listUserDocuments(username = 'guest') {
  try {
    const db = await openDocsDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const idx = tx.objectStore(STORE_NAME).index('username')
      const req = idx.getAll(username)
      req.onsuccess = () => {
        const rows = (req.result || []).sort((a, b) => b.createdAt - a.createdAt)
        resolve(rows)
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    try {
      return JSON.parse(localStorage.getItem(`offlearn_docs_fallback_${username}`) || '[]')
    } catch {
      return []
    }
  }
}

export async function saveUserDocument(username = 'guest', doc) {
  const record = {
    ...doc,
    username,
    createdAt: doc.createdAt || Date.now(),
  }
  try {
    const db = await openDocsDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    const current = await listUserDocuments(username)
    const next = [record, ...current.filter((d) => d.id !== record.id)]
    localStorage.setItem(`offlearn_docs_fallback_${username}`, JSON.stringify(next))
  }
  return listUserDocuments(username)
}

export async function deleteUserDocument(username = 'guest', docId) {
  try {
    const db = await openDocsDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(docId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    const current = await listUserDocuments(username)
    const next = current.filter((d) => d.id !== docId)
    localStorage.setItem(`offlearn_docs_fallback_${username}`, JSON.stringify(next))
  }
  return listUserDocuments(username)
}