import { useCallback, useEffect, useRef, useState } from 'react'
import type { Machine } from '../data/machines'
import { LOGIN_BONUS } from '../data/machines'
import { firebaseEnabled, loadCloudPlayer, saveCloudPlayer, submitCloudScore } from './firebase'

export interface DailyStats { inserted: number; paid: number; slots: number; balls: number; plays: number; claimed: string[] }

export interface PlayerState {
  name: string
  medals: number
  tickets: number
  xp: number
  totalWon: number
  totalInserted: number
  jackpots: number
  ballsWon: number
  loginStreak: number
  lastLoginDate: string
  bonusClaimedDate: string
  daily: DailyStats
  dailyDate: string
  customMachines: Machine[]
  jackpotsByMachine: Record<string, number>
  shopClaimDate: string
}

const today = () => new Date().toISOString().slice(0, 10)

const freshDaily = (): DailyStats => ({ inserted: 0, paid: 0, slots: 0, balls: 0, plays: 0, claimed: [] })

export const initialPlayer = (): PlayerState => ({
  name: 'プレイヤー',
  medals: 500,
  tickets: 0,
  xp: 0,
  totalWon: 0,
  totalInserted: 0,
  jackpots: 0,
  ballsWon: 0,
  loginStreak: 0,
  lastLoginDate: '',
  bonusClaimedDate: '',
  daily: freshDaily(),
  dailyDate: today(),
  customMachines: [],
  jackpotsByMachine: {},
  shopClaimDate: '',
})

const KEY = 'desugi-souko-player-v1'

function loadLocal(): PlayerState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return initialPlayer()
    const p = { ...initialPlayer(), ...(JSON.parse(raw) as PlayerState) }
    if (p.dailyDate !== today()) { p.daily = freshDaily(); p.dailyDate = today() }
    return p
  } catch { return initialPlayer() }
}

export function levelOf(xp: number) { return Math.floor(Math.sqrt(xp / 100)) + 1 }
export function xpForLevel(lv: number) { return (lv - 1) * (lv - 1) * 100 }

export function usePlayer() {
  const [player, setPlayer] = useState<PlayerState>(loadLocal)
  const ref = useRef(player)
  ref.current = player
  const [cloudReady, setCloudReady] = useState(false)

  // persist local + cloud (debounced by effect)
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(player))
    if (firebaseEnabled) {
      const t = setTimeout(() => { void saveCloudPlayer(player) }, 800)
      return () => clearTimeout(t)
    }
  }, [player])

  // load cloud once
  useEffect(() => {
    if (!firebaseEnabled) return
    void (async () => {
      const cloud = await loadCloudPlayer()
      if (cloud) setPlayer((cur) => ({ ...cur, ...cloud }))
      setCloudReady(true)
    })()
  }, [])

  const update = useCallback((fn: (p: PlayerState) => PlayerState) => setPlayer(fn), [])

  const spend = useCallback((n: number): boolean => {
    if (ref.current.medals < n) return false
    setPlayer((p) => ({ ...p, medals: p.medals - n, totalInserted: p.totalInserted + n, daily: { ...p.daily, inserted: p.daily.inserted + n } }))
    return true
  }, [])

  const earn = useCallback((n: number, kind: 'payout' | 'slot' | 'jackpot' | 'ball' | 'bonus' | 'mission' | 'shop' = 'payout') => {
    if (n <= 0) return
    setPlayer((p) => {
      const next: PlayerState = {
        ...p,
        medals: p.medals + n,
        totalWon: kind === 'payout' || kind === 'slot' || kind === 'jackpot' || kind === 'ball' ? p.totalWon + n : p.totalWon,
        xp: p.xp + Math.ceil(n / 5),
        jackpots: kind === 'jackpot' ? p.jackpots + 1 : p.jackpots,
        ballsWon: kind === 'ball' ? p.ballsWon + 1 : p.ballsWon,
        tickets: kind === 'jackpot' ? p.tickets + 5 : kind === 'ball' ? p.tickets + 1 : p.tickets,
        daily: {
          ...p.daily,
          paid: kind === 'payout' || kind === 'slot' || kind === 'jackpot' || kind === 'ball' ? p.daily.paid + n : p.daily.paid,
          slots: kind === 'slot' || kind === 'jackpot' ? p.daily.slots + 1 : p.daily.slots,
          balls: kind === 'ball' ? p.daily.balls + 1 : p.daily.balls,
        },
      }
      if (firebaseEnabled) void submitCloudScore(next.name, next.totalWon)
      return next
    })
  }, [])

  const recordSlot = useCallback(() => {
    setPlayer((p) => ({ ...p, daily: { ...p.daily, slots: p.daily.slots + 1 } }))
  }, [])

  const startPlay = useCallback(() => {
    setPlayer((p) => ({ ...p, daily: { ...p.daily, plays: p.daily.plays + 1 } }))
  }, [])

  const claimLoginBonus = useCallback((): number => {
    const t = today()
    if (ref.current.bonusClaimedDate === t) return 0
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
    const streak = ref.current.lastLoginDate === yesterday ? Math.min(ref.current.loginStreak + 1, 7) : 1
    const amount = LOGIN_BONUS[streak - 1]
    setPlayer((p) => ({ ...p, medals: p.medals + amount, loginStreak: streak, lastLoginDate: t, bonusClaimedDate: t }))
    return amount
  }, [])

  const canClaimBonus = player.bonusClaimedDate !== today()
  const nextBonusDay = (() => {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
    return player.lastLoginDate === yesterday ? Math.min(player.loginStreak + 1, 7) : 1
  })()

  return { player, update, spend, earn, recordSlot, startPlay, claimLoginBonus, canClaimBonus, nextBonusDay, cloudReady, firebaseEnabled }
}
