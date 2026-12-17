export type Difficulty = 'かんたん' | 'ふつう' | 'むずかしい'

export interface Machine {
  id: string
  no: number
  name: string
  type: string
  difficulty: Difficulty
  cost: number // 0 = FREE entry
  jackpotBase: number
  pusherSpeed: number // 0.6 - 1.6
  accent: string
  accent2: string
  coinColor: string
  feature: string
  description: string
  layout: 'standard' | 'tower' | 'roulette'
  special?: boolean
}

export const MACHINES: Machine[] = [
  { id: 'standard', no: 1, name: 'スタンダード', type: 'プッシャー', difficulty: 'かんたん', cost: 0, jackpotBase: 300, pusherSpeed: 1.0, accent: '#00e69a', accent2: '#2a8fff', coinColor: '#ffc400', feature: 'スロット', description: '基本のプッシャー台。チェッカーにメダルを落としてスロットを回そう。', layout: 'standard' },
  { id: 'tower', no: 2, name: 'ジャックポットタワー', type: 'タワー崩し', difficulty: 'ふつう', cost: 0, jackpotBase: 800, pusherSpeed: 0.9, accent: '#ffb300', accent2: '#ff3e9a', coinColor: '#ffd94d', feature: 'タワー', description: '中央のメダルタワーを崩すと大量払い出し。狙いはタワーの足元。', layout: 'tower' },
  { id: 'roulette', no: 3, name: 'ルーレット', type: 'ルーレット付き', difficulty: 'ふつう', cost: 0, jackpotBase: 600, pusherSpeed: 1.05, accent: '#ff3e9a', accent2: '#8b3dff', coinColor: '#ffc400', feature: 'ルーレット', description: 'ボーナスボールを落とすとルーレットで最大100枚。', layout: 'roulette' },
  { id: 'slot777', no: 4, name: 'スロット777', type: 'スロット特化', difficulty: 'ふつう', cost: 0, jackpotBase: 777, pusherSpeed: 1.1, accent: '#ff4d4d', accent2: '#ffb300', coinColor: '#ffe066', feature: '777', description: '777が揃えばジャックポット全額。チェッカー出現率アップ。', layout: 'standard' },
  { id: 'pirate', no: 5, name: '海賊の宝箱', type: 'プッシャー', difficulty: 'かんたん', cost: 0, jackpotBase: 450, pusherSpeed: 0.85, accent: '#2a8fff', accent2: '#00e69a', coinColor: '#ffc400', feature: '宝箱ボール', description: '宝箱ボールを落とすとお宝払い出し。初心者おすすめ。', layout: 'standard' },
  { id: 'dino', no: 6, name: '恐竜ワールド', type: 'タワー崩し', difficulty: 'むずかしい', cost: 0, jackpotBase: 1200, pusherSpeed: 1.2, accent: '#00c853', accent2: '#ffb300', coinColor: '#ffd94d', feature: '恐竜タワー', description: '高く積まれたタワーと速いプッシャー。上級者向け高配当。', layout: 'tower' },
  { id: 'space', no: 7, name: '宇宙ステーション', type: 'ルーレット付き', difficulty: 'むずかしい', cost: 0, jackpotBase: 1500, pusherSpeed: 1.25, accent: '#8b3dff', accent2: '#2a8fff', coinColor: '#e0e6ff', feature: '宇宙ルーレット', description: '無重力ルーレットでジャックポットチャンス。', layout: 'roulette' },
  { id: 'sakura', no: 8, name: '桜吹雪', type: 'プッシャー', difficulty: 'かんたん', cost: 0, jackpotBase: 400, pusherSpeed: 0.8, accent: '#ff7ab8', accent2: '#ff3e9a', coinColor: '#ffd1e8', feature: '桜ボール', description: 'ゆったりプッシャーでじっくり増やす癒し台。', layout: 'standard' },
  { id: 'goldrush', no: 9, name: 'ゴールドラッシュ', type: 'タワー崩し', difficulty: 'むずかしい', cost: 0, jackpotBase: 2000, pusherSpeed: 1.35, accent: '#ffb300', accent2: '#ff7a00', coinColor: '#ffc400', feature: '金塊タワー', description: '金塊タワーを崩せば一攫千金。プッシャーは高速。', layout: 'tower' },
  { id: 'fever', no: 10, name: 'フィーバーマックス', type: 'スロット特化', difficulty: 'ふつう', cost: 0, jackpotBase: 1000, pusherSpeed: 1.15, accent: '#ff7a00', accent2: '#ff3e9a', coinColor: '#ffe066', feature: 'フィーバー', description: 'フィーバー突入で払い出し2倍。熱い台。', layout: 'standard', special: true },
  { id: 'warehouse', no: 11, name: '倉庫スペシャル', type: 'オールスター', difficulty: 'むずかしい', cost: 0, jackpotBase: 3000, pusherSpeed: 1.3, accent: '#00e69a', accent2: '#ffb300', coinColor: '#ffc400', feature: '全部入り', description: 'タワー＋ルーレット＋スロット全部入り。倉庫の最終台。', layout: 'tower', special: true },
]

export const LOGIN_BONUS = [50, 80, 100, 150, 200, 300, 500]

export interface MissionDef {
  id: string
  title: string
  target: number
  reward: number
  key: 'inserted' | 'paid' | 'slots' | 'balls' | 'plays'
}

export const MISSIONS: MissionDef[] = [
  { id: 'm1', title: 'メダルを10枚投入する', target: 10, reward: 30, key: 'inserted' },
  { id: 'm2', title: '払い出しで20枚ゲットする', target: 20, reward: 50, key: 'paid' },
  { id: 'm3', title: 'スロットを3回回す', target: 3, reward: 50, key: 'slots' },
  { id: 'm4', title: 'ボーナスボールを1個落とす', target: 1, reward: 80, key: 'balls' },
  { id: 'm5', title: 'メダルを50枚投入する', target: 50, reward: 100, key: 'inserted' },
  { id: 'm6', title: '払い出しで100枚ゲットする', target: 100, reward: 200, key: 'paid' },
]

export const SEED_RANKING = [
  { name: 'メダル王', score: 18420 },
  { name: 'プッシャー職人', score: 15230 },
  { name: '777ハンター', score: 13980 },
  { name: '倉庫の主', score: 11240 },
  { name: 'コインコレクター', score: 9870 },
  { name: 'フィーバー太郎', score: 8640 },
  { name: 'タワー崩し屋', score: 7210 },
  { name: 'ルーレット姫', score: 6350 },
  { name: '新人プレイヤー', score: 4200 },
  { name: 'メダル見習い', score: 3100 },
]
