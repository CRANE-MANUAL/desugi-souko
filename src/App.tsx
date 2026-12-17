import { useEffect, useMemo, useState } from 'react'
import { MACHINES, LOGIN_BONUS, MISSIONS, SEED_RANKING, type Machine, type Difficulty } from './data/machines'
import { usePlayer, levelOf, xpForLevel } from './lib/store'
import { fetchCloudRanking, fetchApiRanking, submitApiScore } from './lib/firebase'
import MedalGame from './game/MedalGame'
import { sfx } from './lib/sound'

type Screen = 'home' | 'stages' | 'ranking' | 'shop' | 'missions' | 'create' | 'arcade' | 'game'

const SITE_NAME = 'ですぎ倉庫'

function MedalPill({ medals, onPlus }: { medals: number; onPlus?: () => void }) {
  return (
    <div className="medal-pill">
      <span className="coin-ico">M</span>
      <span>{medals.toLocaleString()}</span>
      {onPlus && <button className="pill-plus" onClick={onPlus} aria-label="メダル追加">+</button>}
    </div>
  )
}

function MachineThumb({ m, large }: { m: Machine; large?: boolean }) {
  return (
    <div className={`thumb ${large ? 'large' : ''}`} style={{ background: `linear-gradient(150deg, ${m.accent}33, #0a1430 55%, ${m.accent2}33)` }}>
      <div className="thumb-cabinet" style={{ borderColor: m.accent }}>
        <div className="thumb-board" style={{ background: m.accent }}>{m.type}</div>
        <div className="thumb-pile">
          {Array.from({ length: large ? 18 : 12 }).map((_, i) => (
            <span key={i} className="thumb-coin" style={{ background: m.coinColor, left: `${8 + (i % 6) * 15}%`, bottom: `${6 + Math.floor(i / 6) * 16}%` }} />
          ))}
          {m.layout === 'tower' && <span className="thumb-tower" style={{ background: m.coinColor }} />}
        </div>
        <div className="thumb-pusher" style={{ background: m.accent2 }} />
      </div>
      {m.special && <span className="badge-special">SPECIAL</span>}
    </div>
  )
}

function diffClass(d: Difficulty) { return d === 'かんたん' ? 'easy' : d === 'ふつう' ? 'normal' : 'hard' }

export default function App() {
  const { player, update, spend, earn, recordSlot, startPlay, claimLoginBonus, canClaimBonus, nextBonusDay, firebaseEnabled } = usePlayer()
  const [screen, setScreen] = useState<Screen>('home')
  const [current, setCurrent] = useState<Machine>(MACHINES[0])
  const [heroIdx, setHeroIdx] = useState(0)
  const [filter, setFilter] = useState<'すべて' | Difficulty>('すべて')
  const [showBonus, setShowBonus] = useState(false)
  const [bonusMsg, setBonusMsg] = useState('')
  const [rankTab, setRankTab] = useState<'total' | 'daily'>('total')
  const [cloudRanking, setCloudRanking] = useState<{ name: string; score: number }[] | null>(null)
  const [rankSource, setRankSource] = useState('')
  const [portraitOk, setPortraitOk] = useState(false)
  const [isPortrait, setIsPortrait] = useState(window.innerHeight > window.innerWidth)
  const [nameInput, setNameInput] = useState(player.name)
  const [toast, setToast] = useState('')

  const allMachines = useMemo(() => [...MACHINES, ...player.customMachines], [player.customMachines])
  const level = levelOf(player.xp)
  const xpNow = player.xp - xpForLevel(level)
  const xpNext = xpForLevel(level + 1) - xpForLevel(level)

  useEffect(() => {
    const onResize = () => setIsPortrait(window.innerHeight > window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (canClaimBonus) { const t = setTimeout(() => setShowBonus(true), 900); return () => clearTimeout(t) }
  }, [canClaimBonus])

  useEffect(() => {
    if (screen !== 'ranking') return
    void (async () => {
      const cloud = await fetchCloudRanking()
      if (cloud && cloud.length) { setCloudRanking(cloud); setRankSource('Firebase'); return }
      const api = await fetchApiRanking()
      if (api && api.length) { setCloudRanking(api); setRankSource('Cloudflare'); return }
      setCloudRanking(null); setRankSource('ローカル')
    })()
    void submitApiScore(player.name, player.totalWon)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen])

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2400) }

  const playMachine = (m: Machine) => {
    setCurrent(m)
    startPlay()
    setScreen('game')
    sfx.click()
  }

  const jackpotOf = (m: Machine) => player.jackpotsByMachine[m.id] ?? m.jackpotBase
  const setJackpot = (m: Machine, v: number) => update((p) => ({ ...p, jackpotsByMachine: { ...p.jackpotsByMachine, [m.id]: v } }))

  const hero = allMachines[heroIdx % allMachines.length]

  const rankingRows = useMemo(() => {
    const base = cloudRanking ?? SEED_RANKING
    const rows = [...base]
    if (rankTab === 'total') {
      const mine = { name: `${player.name}（あなた）`, score: player.totalWon }
      const filtered = rows.filter((r) => !r.name.includes('あなた'))
      filtered.push(mine)
      return filtered.sort((a, b) => b.score - a.score).slice(0, 20)
    }
    return rows.map((r, i) => ({ name: r.name, score: Math.max(10, Math.round(r.score / (30 + i * 4))) })).sort((a, b) => b.score - a.score)
  }, [cloudRanking, player.name, player.totalWon, rankTab])

  const claimMission = (id: string, reward: number) => {
    update((p) => ({ ...p, medals: p.medals + reward, daily: { ...p.daily, claimed: [...p.daily.claimed, id] } }))
    sfx.win(); showToast(`ミッション報酬 ${reward}枚 獲得！`)
  }

  const header = (title: string) => (
    <div className="sub-header">
      <button className="pill pill-back" onClick={() => setScreen('home')}>← 戻る</button>
      <div className="sub-title"><span className="title-ico">●</span>{title}</div>
      <MedalPill medals={player.medals} onPlus={() => setScreen('shop')} />
    </div>
  )

  if (screen === 'game') {
    return (
      <div className="app-shell">
        <MedalGame
          machine={current}
          medals={player.medals}
          jackpot={jackpotOf(current)}
          onSpend={spend}
          onEarn={earn}
          onRecordSlot={recordSlot}
          onJackpotChange={(v) => setJackpot(current, v)}
          onExit={() => setScreen('stages')}
        />
        {toast && <div className="toast">{toast}</div>}
      </div>
    )
  }

  return (
    <div className="app-shell">
      {isPortrait && !portraitOk && (
        <div className="rotate-overlay">
          <div className="rotate-box">
            <div className="rotate-icon">↻</div>
            <h2>横画面がおすすめです</h2>
            <p>{SITE_NAME}は横画面で遊ぶと3D台が見やすくなります。スマホを横向きにしてください。</p>
            <button className="btn-cta" onClick={() => setPortraitOk(true)}>このまま表示</button>
          </div>
        </div>
      )}

      {screen === 'home' && (
        <div className="home">
          <div className="home-header">
            <div className="logo">
              <span className="logo-mark">M</span>
              <span className="logo-text">{SITE_NAME}</span>
            </div>
            <div className="user-chip">
              <span className="lv-badge">Lv.{level}</span>
              <span className="user-name">{player.name}</span>
              <span className="xp-bar"><span style={{ width: `${Math.min(100, (xpNow / xpNext) * 100)}%` }} /></span>
            </div>
            <button className="bell" onClick={() => setShowBonus(true)} aria-label="お知らせ">🔔{canClaimBonus && <span className="bell-dot" />}</button>
            <MedalPill medals={player.medals} onPlus={() => setScreen('shop')} />
            <div className="ticket-pill">🎟 {player.tickets}</div>
          </div>

          <div className="home-main">
            <div className="hero-card">
              <MachineThumb m={hero} large />
              <div className="hero-overlay">
                <span className="stage-label">STAGE {String(hero.no).padStart(2, '0')}</span>
                <div className="hero-name">{hero.name}</div>
                <div className="hero-desc">{hero.description}</div>
                <div className="hero-meta">
                  <span className={`diff-pill ${diffClass(hero.difficulty)}`}>{hero.difficulty}</span>
                  <span className="free-pill">FREE</span>
                  <span className="jp-mini">JP {jackpotOf(hero).toLocaleString()}枚</span>
                </div>
                <button className="btn-cta hero-play" onClick={() => playMachine(hero)}>プレイ開始</button>
              </div>
              <button className="hero-arrow left" onClick={() => setHeroIdx((heroIdx - 1 + allMachines.length) % allMachines.length)}>‹</button>
              <button className="hero-arrow right" onClick={() => setHeroIdx((heroIdx + 1) % allMachines.length)}>›</button>
              <div className="hero-dots">
                {allMachines.slice(0, 8).map((_, i) => (
                  <span key={i} className={i === heroIdx % 8 ? 'on' : ''} onClick={() => setHeroIdx(i)} />
                ))}
              </div>
            </div>

            <div className="menu-grid">
              <button className="menu-tile green" onClick={() => setScreen('stages')}><span className="tile-ico">▦</span>ステージ選択</button>
              <button className="menu-tile" onClick={() => setScreen('arcade')}><span className="tile-ico">⌂</span>ゲーセン</button>
              <button className="menu-tile" onClick={() => setScreen('create')}><span className="tile-ico">✎</span>クリエイト</button>
              <button className="menu-tile" onClick={() => setScreen('ranking')}><span className="tile-ico">♛</span>ランキング</button>
              <button className="menu-tile" onClick={() => setScreen('shop')}><span className="tile-ico">🛒</span>ショップ</button>
              <button className="menu-tile" onClick={() => setShowBonus(true)}><span className="tile-ico">🎁</span>ボーナス{canClaimBonus && <span className="tile-dot" />}</button>
              <button className="menu-tile" onClick={() => setScreen('missions')}><span className="tile-ico">✓</span>ミッション</button>
              <button className="menu-tile" onClick={() => playMachine(allMachines[Math.floor(Math.random() * allMachines.length)])}><span className="tile-ico">⚡</span>おまかせ台</button>
            </div>
          </div>

          <div className="home-stats">
            <span>総獲得 {player.totalWon.toLocaleString()}枚</span>
            <span>ジャックポット {player.jackpots}回</span>
            <span>ボーナスボール {player.ballsWon}個</span>
            <span className="db-badge">{firebaseEnabled ? 'Firebase連携中' : 'ローカルセーブ'}</span>
          </div>
        </div>
      )}

      {screen === 'stages' && (
        <div className="screen">
          {header('ステージ選択')}
          <div className="filter-tabs">
            {(['すべて', 'かんたん', 'ふつう', 'むずかしい'] as const).map((f) => (
              <button key={f} className={`filter-tab ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>{f}</button>
            ))}
          </div>
          <div className="stage-grid">
            {allMachines.filter((m) => filter === 'すべて' || m.difficulty === filter).map((m) => (
              <div key={m.id} className="stage-card">
                <MachineThumb m={m} />
                <div className="stage-card-body">
                  <span className="stage-no">STAGE {String(m.no).padStart(2, '0')}</span>
                  <span className={`diff-pill ${diffClass(m.difficulty)}`}>{m.difficulty}</span>
                  <div className="stage-name">{m.name}</div>
                  <div className="stage-feature">{m.feature} ・ JP {jackpotOf(m).toLocaleString()}枚</div>
                  <span className="free-pill">FREE</span>
                  <button className="btn-play" onClick={() => playMachine(m)}>プレイ</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {screen === 'ranking' && (
        <div className="screen">
          {header('ランキング')}
          <div className="filter-tabs">
            <button className={`filter-tab ${rankTab === 'total' ? 'active' : ''}`} onClick={() => setRankTab('total')}>総合</button>
            <button className={`filter-tab ${rankTab === 'daily' ? 'active' : ''}`} onClick={() => setRankTab('daily')}>デイリー</button>
            <span className="rank-source">データ: {rankSource || '読み込み中'}</span>
          </div>
          <div className="podium">
            {[1, 0, 2].map((idx) => {
              const r = rankingRows[idx]
              if (!r) return null
              return (
                <div key={idx} className={`podium-item rank-${idx + 1}`}>
                  <div className="podium-medal">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</div>
                  <div className="podium-name">{r.name}</div>
                  <div className="podium-score">{r.score.toLocaleString()}枚</div>
                  <div className="podium-block">{idx + 1}</div>
                </div>
              )
            })}
          </div>
          <div className="rank-list">
            {rankingRows.slice(3).map((r, i) => (
              <div key={i} className={`rank-row ${r.name.includes('あなた') ? 'me' : ''}`}>
                <span className="rank-no">{i + 4}</span>
                <span className="rank-avatar">{r.name.slice(0, 1)}</span>
                <span className="rank-name">{r.name}</span>
                <span className="rank-score">{r.score.toLocaleString()}枚</span>
              </div>
            ))}
          </div>
          <div className="name-edit">
            <label>ランキング表示名</label>
            <input value={nameInput} maxLength={12} onChange={(e) => setNameInput(e.target.value)} />
            <button className="btn-green" onClick={() => { update((p) => ({ ...p, name: nameInput.trim() || p.name })); showToast('表示名を変更しました') }}>保存</button>
          </div>
        </div>
      )}

      {screen === 'shop' && (
        <div className="screen">
          {header('ショップ')}
          <div className="shop-grid">
            <div className="shop-card">
              <div className="shop-ico">🎁</div>
              <div className="shop-amount">100枚</div>
              <div className="shop-note">デイリーフリーパック</div>
              <button className="btn-cta" disabled={player.shopClaimDate === new Date().toISOString().slice(0, 10)} onClick={() => {
                update((p) => ({ ...p, medals: p.medals + 100, shopClaimDate: new Date().toISOString().slice(0, 10) }))
                sfx.win(); showToast('100枚受け取りました')
              }}>{player.shopClaimDate === new Date().toISOString().slice(0, 10) ? '受け取り済み' : '無料で受け取る'}</button>
            </div>
            {[50, 150, 400].map((amt, i) => {
              const cost = [1, 3, 7][i]
              return (
                <div key={amt} className="shop-card">
                  <div className="shop-ico">🪙</div>
                  <div className="shop-amount">{amt}枚</div>
                  <div className="shop-note">チケット{cost}枚と交換</div>
                  <button className="btn-green" disabled={player.tickets < cost} onClick={() => {
                    update((p) => ({ ...p, medals: p.medals + amt, tickets: p.tickets - cost }))
                    sfx.win(); showToast(`${amt}枚と交換しました`)
                  }}>交換する</button>
                </div>
              )
            })}
            <div className="shop-card">
              <div className="shop-ico">⚡</div>
              <div className="shop-amount">500枚</div>
              <div className="shop-note">メダルが0になった時の救済パック</div>
              <button className="btn-green" disabled={player.medals > 0} onClick={() => { update((p) => ({ ...p, medals: p.medals + 500 })); sfx.win(); showToast('500枚補充しました') }}>補充する</button>
            </div>
          </div>
          <p className="screen-note">チケットはジャックポット（+5）とボーナスボール（+1）で手に入ります。課金なしで全台遊べます。</p>
        </div>
      )}

      {screen === 'missions' && (
        <div className="screen">
          {header('ミッション')}
          <div className="mission-list">
            {MISSIONS.map((ms) => {
              const progress = player.daily[ms.key]
              const done = progress >= ms.target
              const claimed = player.daily.claimed.includes(ms.id)
              return (
                <div key={ms.id} className="mission-row">
                  <div className="mission-info">
                    <div className="mission-title">{ms.title}</div>
                    <div className="mission-bar"><span style={{ width: `${Math.min(100, (progress / ms.target) * 100)}%` }} /></div>
                    <div className="mission-progress">{Math.min(progress, ms.target)} / {ms.target} ・ 報酬 {ms.reward}枚</div>
                  </div>
                  <button className="btn-cta" disabled={!done || claimed} onClick={() => claimMission(ms.id, ms.reward)}>
                    {claimed ? '受け取り済み' : done ? '受け取る' : '進行中'}
                  </button>
                </div>
              )
            })}
          </div>
          <p className="screen-note">ミッションは毎日リセットされます。</p>
        </div>
      )}

      {screen === 'arcade' && (
        <div className="screen">
          {header('マイゲーセン')}
          <div className="arcade-stats">
            <div className="stat-card"><span>レベル</span><b>Lv.{level}</b></div>
            <div className="stat-card"><span>総獲得</span><b>{player.totalWon.toLocaleString()}枚</b></div>
            <div className="stat-card"><span>総投入</span><b>{player.totalInserted.toLocaleString()}枚</b></div>
            <div className="stat-card"><span>ジャックポット</span><b>{player.jackpots}回</b></div>
            <div className="stat-card"><span>ボーナスボール</span><b>{player.ballsWon}個</b></div>
            <div className="stat-card"><span>チケット</span><b>{player.tickets}枚</b></div>
          </div>
          <h3 className="section-title">配置した台</h3>
          {player.customMachines.length === 0 ? (
            <p className="screen-note">クリエイトで作った台がここに配置されます。</p>
          ) : (
            <div className="stage-grid">
              {player.customMachines.map((m) => (
                <div key={m.id} className="stage-card">
                  <MachineThumb m={m} />
                  <div className="stage-card-body">
                    <div className="stage-name">{m.name}</div>
                    <button className="btn-play" onClick={() => playMachine(m)}>プレイ</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {screen === 'create' && <CreateScreen onPlay={playMachine} onSave={(m) => { update((p) => ({ ...p, customMachines: [...p.customMachines.filter((x) => x.id !== m.id), m] })); showToast('ゲーセンに配置しました') }} header={header} />}

      {showBonus && (
        <div className="modal-overlay" onClick={() => setShowBonus(false)}>
          <div className="modal bonus-modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowBonus(false)}>×</button>
            <h2>ログインボーナス</h2>
            <div className="bonus-grid">
              {LOGIN_BONUS.map((amt, i) => {
                const day = i + 1
                const isToday = day === nextBonusDay && canClaimBonus
                const done = day < nextBonusDay || (!canClaimBonus && day <= player.loginStreak)
                return (
                  <div key={day} className={`bonus-cell ${isToday ? 'today' : ''} ${done ? 'done' : ''}`}>
                    <span className="bonus-day">Day{day}</span>
                    <span className="bonus-coin">🪙</span>
                    <span className="bonus-amt">{amt}枚</span>
                    {done && <span className="bonus-check">✓</span>}
                  </div>
                )
              })}
            </div>
            {bonusMsg && <p className="bonus-msg">{bonusMsg}</p>}
            <button className="btn-cta" disabled={!canClaimBonus} onClick={() => {
              const amt = claimLoginBonus()
              if (amt > 0) { setBonusMsg(`${amt}枚受け取りました！`); sfx.win() }
            }}>{canClaimBonus ? '受け取る' : '本日受け取り済み'}</button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function CreateScreen({ onPlay, onSave, header }: { onPlay: (m: Machine) => void; onSave: (m: Machine) => void; header: (t: string) => React.ReactNode }) {
  const [name, setName] = useState('マイ台')
  const [baseId, setBaseId] = useState(MACHINES[0].id)
  const [speed, setSpeed] = useState(1.0)
  const [jp, setJp] = useState(500)
  const [layout, setLayout] = useState<Machine['layout']>('standard')
  const [color, setColor] = useState('#ffc400')
  const [msg, setMsg] = useState('')
  const base = MACHINES.find((m) => m.id === baseId) ?? MACHINES[0]

  const build = (): Machine => ({
    ...base,
    id: `custom-${name}-${layout}`,
    no: 99,
    name: name.trim() || 'マイ台',
    type: 'カスタム',
    jackpotBase: jp,
    pusherSpeed: speed,
    layout,
    coinColor: color,
    feature: 'カスタム台',
    description: 'クリエイトで作った台',
  })

  return (
    <div className="screen">
      {header('クリエイトモード')}
      <div className="create-wrap">
        <div className="create-preview">
          <MachineThumb m={build()} large />
          <div className="create-legend">
            <span>プッシャー速度 {speed.toFixed(2)}x</span>
            <span>ジャックポット {jp}枚</span>
            <span>レイアウト {layout === 'standard' ? '標準' : layout === 'tower' ? 'タワー' : 'ルーレット'}</span>
          </div>
          {msg && <p className="bonus-msg">{msg}</p>}
          <div className="create-actions">
            <button className="btn-navy" onClick={() => setMsg('端末に保存しました（ブラウザに自動保存されます）')}>端末保存</button>
            <button className="btn-purple" onClick={() => onSave(build())}>ゲーセン配置</button>
            <button className="btn-blue" onClick={() => { onSave(build()); setMsg('公開しました（Firebase連携時はクラウドにも保存されます）') }}>公開</button>
            <button className="btn-green" onClick={() => onPlay(build())}>遊ぶ</button>
          </div>
          <p className="screen-note">※ クリエイトモードのプレイも獲得数・レベルに反映されます。</p>
        </div>
        <div className="create-panel">
          <label>ステージ名<input value={name} maxLength={14} onChange={(e) => setName(e.target.value)} /></label>
          <label>ベースにする台
            <select value={baseId} onChange={(e) => setBaseId(e.target.value)}>
              {MACHINES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <label>盤面レイアウト
            <div className="seg">
              {(['standard', 'tower', 'roulette'] as const).map((l) => (
                <button key={l} className={layout === l ? 'active' : ''} onClick={() => setLayout(l)}>{l === 'standard' ? '標準' : l === 'tower' ? 'タワー' : 'ルーレット'}</button>
              ))}
            </div>
          </label>
          <label>プッシャー速度 {speed.toFixed(2)}x
            <input type="range" min={0.6} max={1.6} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
          </label>
          <label>ジャックポット初期値 {jp}枚
            <input type="range" min={100} max={3000} step={50} value={jp} onChange={(e) => setJp(Number(e.target.value))} />
          </label>
          <label>メダルの色
            <div className="color-row">
              {['#ffc400', '#ffd1e8', '#e0e6ff', '#b8ffd9', '#ffe0b3'].map((c) => (
                <button key={c} className={`color-dot ${color === c ? 'active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
              ))}
            </div>
          </label>
        </div>
      </div>
    </div>
  )
}
