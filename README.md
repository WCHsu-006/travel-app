# 旅遊行程 PWA

和家人朋友一起規劃、離線查看旅遊行程的手機網頁 App（PWA）。

- 匯入 CSV 行程表：上方 DAY1…DAYn 欄位是每天的行程，空白列之後的分類區塊（美食、甜點 / 咖啡、逛街…）是備案，匯入為「口袋名單」
- 新增 / 編輯 / 刪除 / 調整順序、搬到別天
- 口袋名單一鍵排入某天
- Naver 地圖、Google 地圖導航連結
- 離線可用（Service Worker + 手機本機儲存）
- 分享連結：整份行程壓縮在網址裡，對方打開即可存到自己手機

## 開發

```
npm install
npm run dev
npm test
npm run build
```
