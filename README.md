# ですぎ倉庫｜無料3Dメダルゲーム

ブラウザで遊べる本格3Dメダルプッシャー（メダルゲーム）シミュレーター。
「とれすぎ倉庫」と同じ濃紺アーケードUIデザイン（濃紺背景 #050A1F / ミントグリーン #00E69A / オレンジCTA）で作られています。

## 遊び方
- 台を選んで「プレイ」→ 投入位置（スライダー / 画面ドラッグ）を決めて「メダル投入」
- プッシャーがメダルを押し、手前から落ちたメダルが払い出しになります
- チェッカー（光る輪）にメダルが入るとスロットが回ります。777でジャックポット全額
- ボーナスボールを落とすと払い出し／ルーレット
- ジャックポット後はFEVER（払い出し2倍）

## 機能
- 3D物理演算（Three.js + cannon-es）：プッシャー、メダルの積み重なり、タワー崩し
- 台11種（標準／タワー／ルーレット／スロット特化）＋クリエイトで自作台
- スロット＆プログレッシブ・ジャックポット、ルーレット、フィーバー
- ランキング（表彰台＋リスト）、7日間ログインボーナス、デイリーミッション、ショップ（無料パック／チケット交換）、マイゲーセン、レベル＆XP
- カメラ切替（正面／全体／横）、AUTO投入、×1/×5/×10、効果音（WebAudio生成）、PWA対応、横画面推奨UI

## 開発
```bash
npm install
npm run dev     # 開発サーバー
npm run build   # 本番ビルド（dist/）
```

## データベース
優先順位で自動切替します。設定なしでもローカルセーブで全機能が動きます。

1. **Firebase**（任意）: `.env.example` を `.env.local` にコピーして値を入れ、Firebaseコンソールで「匿名認証」と「Firestore」を有効化し、`firestore.rules` を適用。セーブデータとランキングがクラウド保存されます。
2. **Cloudflare D1**（任意）: `npx wrangler d1 create desugi-souko-db` → `wrangler.toml` のD1設定を有効化 → `npx wrangler d1 execute desugi-souko-db --file=schema.sql --remote`。ランキングAPI（`functions/api/ranking.ts`）がD1を使います。
3. **ローカル**: 上記なしの場合は localStorage ＋ シードランキング。

## デプロイ（Cloudflare Pages）
```bash
npm run build
npx wrangler pages deploy dist --project-name desugi-souko
```
GitHub連携で自動デプロイする場合は、Cloudflare Pagesでこのリポジトリを選び、ビルドコマンド `npm run build`、出力ディレクトリ `dist` を指定してください。
