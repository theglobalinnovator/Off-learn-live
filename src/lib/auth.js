const USERS_KEY = 'offlearn_users_v1'
const SESSION_KEY = 'offlearn_session_v1'

async function hashPassword(password, salt) {
  const enc = new TextEncoder()
  const data = enc.encode(`${salt}:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function readUsers() {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '[]')
  } catch {
    return []
  }
}

function writeUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users))
}

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
  } catch {
    return null
  }
}

export function logoutUser() {
  localStorage.removeItem(SESSION_KEY)
}

export async function signUpUser({ name, username, password, level, role }) {
  const cleanName = name.trim()
  const cleanUsername = username.trim().toLowerCase()

  if (!cleanName || !cleanUsername || password.length < 4) {
    throw new Error('Enter your name, a username, and a password (4+ chars).')
  }

  const users = readUsers()
  if (users.some((u) => u.username === cleanUsername)) {
    throw new Error('That username already exists on this device.')
  }

  const salt = crypto.randomUUID()
  const passwordHash = await hashPassword(password, salt)

  const record = {
    name: cleanName,
    username: cleanUsername,
    level: level || '300L',
    role: role || 'Student',
    salt,
    passwordHash,
  }

  writeUsers([...users, record])

  const session = {
    name: record.name,
    username: record.username,
    level: record.level,
    role: record.role,
    signedInAt: Date.now(),
  }

  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

export async function loginUser({ username, password }) {
  const cleanUsername = username.trim().toLowerCase()
  const users = readUsers()
  const record = users.find((u) => u.username === cleanUsername)

  if (!record) {
    throw new Error('No local account found with that username.')
  }

  const candidateHash = await hashPassword(password, record.salt)
  if (candidateHash !== record.passwordHash) {
    throw new Error('Incorrect password.')
  }

  const session = {
    name: record.name,
    username: record.username,
    level: record.level,
    role: record.role,
    signedInAt: Date.now(),
  }

  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}