// Firebase integration (optional).
// Set VITE_FIREBASE_* env vars (see .env.example) to enable cloud save + ranking.
// Without them the game runs fully on localStorage + the Cloudflare Pages API fallback.
import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth'
import { getFirestore, doc, getDoc, setDoc, collection, query, orderBy, limit, getDocs, serverTimestamp, type Firestore } from 'firebase/firestore'
import type { PlayerState } from './store'

const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
}

export const firebaseEnabled = Boolean(cfg.apiKey && cfg.projectId && cfg.appId)

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null
let uid: string | null = null

async function ensure() {
  if (!firebaseEnabled) return false
  if (!app) {
    app = initializeApp(cfg as Record<string, string>)
    auth = getAuth(app)
    db = getFirestore(app)
  }
  if (!uid) {
    const cred = await signInAnonymously(auth!)
    uid = cred.user.uid
  }
  return true
}

export async function loadCloudPlayer(): Promise<Partial<PlayerState> | null> {
  try {
    if (!(await ensure())) return null
    const snap = await getDoc(doc(db!, 'players', uid!))
    return snap.exists() ? (snap.data() as Partial<PlayerState>) : null
  } catch { return null }
}

export async function saveCloudPlayer(p: PlayerState) {
  try {
    if (!(await ensure())) return
    const { ...data } = p
    await setDoc(doc(db!, 'players', uid!), { ...data, updatedAt: serverTimestamp() }, { merge: true })
  } catch { /* offline: local save remains */ }
}

export async function submitCloudScore(name: string, score: number) {
  try {
    if (!(await ensure())) return
    await setDoc(doc(db!, 'ranking', uid!), { name, score, updatedAt: serverTimestamp() }, { merge: true })
  } catch { /* ignore */ }
}

export async function fetchCloudRanking(): Promise<{ name: string; score: number }[] | null> {
  try {
    if (!(await ensure())) return null
    const q = query(collection(db!, 'ranking'), orderBy('score', 'desc'), limit(50))
    const snaps = await getDocs(q)
    return snaps.docs.map((d) => ({ name: String(d.data().name ?? 'プレイヤー'), score: Number(d.data().score ?? 0) }))
  } catch { return null }
}

// Cloudflare Pages Functions fallback (functions/api/ranking.ts). Works when deployed
// to Cloudflare Pages, with or without a D1 binding.
export async function fetchApiRanking(): Promise<{ name: string; score: number }[] | null> {
  try {
    const r = await fetch('/api/ranking')
    if (!r.ok) return null
    const j = (await r.json()) as { ranking?: { name: string; score: number }[] }
    return j.ranking ?? null
  } catch { return null }
}

export async function submitApiScore(name: string, score: number) {
  try {
    await fetch('/api/ranking', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, score }) })
  } catch { /* local only */ }
}
