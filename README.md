# CampuShare — 政大校園二手交易平台

全端網頁應用 ｜ Node.js · Express · MySQL · JavaScript ｜ 114 學年度資料庫管理系統課程團隊專案（第 16 組）

CampuShare 是專為政大學生打造的二手交易平台。校園裡的教科書、家電、服飾等物品流通需求高，本平台限定 `@nccu.edu.tw` 信箱註冊，讓學生能在同一個地方**販售、贈送、出租**物品，或**發布徵求**，並透過站內聊天室完成從預約到互評的完整交易流程。

## 專案亮點

- **完整的交易閉環**：刊登 → 搜尋 → 聊天 → 預約 → 面交完成 → 互評，出租另有起租與歸還確認。
- **資料一致性**：預約、完成交易、檢舉審核等多步驟寫入以資料庫 transaction 包裝，失敗時整筆回復。
- **併發控制**：以 `SELECT ... FOR UPDATE` 列鎖避免同一商品被重複預約。
- **信任機制**：結合評價、檢舉、管理員審核與信用分數，分數過低即停權。
- **身分驗證與權限**：政大信箱限定註冊、bcrypt 密碼雜湊、JWT 登入、管理員角色控管。

## 功能

| 類別 | 內容 |
| --- | --- |
| 帳號 | 政大信箱註冊與登入 |
| 商品 | 四種刊登類型：販售（價格為 0 即贈送）、出租、徵購、徵租；支援多張圖片上傳 |
| 瀏覽 | 關鍵字搜尋、兩層分類篩選、類型與價格區間篩選、排序 |
| 聊天室 | 文字與圖片訊息、未讀提示、商品資訊卡、預約請求卡 |
| 交易 | 預約、接受、拒絕、撤回、取消、完成 |
| 通知 | 交易進度、收到評價、檢舉結果 |
| 個人頁面 | 個人資料與頭像、我的刊登、交易紀錄、評價與違規紀錄 |
| 評價與檢舉 | 交易後 1–5 分評價；檢舉可附截圖 |
| 管理後台 | 檢舉審核、自動扣分並通知相關使用者 |

## 技術架構

| 層級 | 技術 |
| --- | --- |
| 前端 | 原生 HTML / CSS / JavaScript（ES Modules） |
| 後端 | Node.js、Express 5、REST API |
| 資料庫 | MySQL 8（`mysql2` 連線池、SSL 連線雲端資料庫） |
| 驗證 | Passport、JSON Web Token、bcrypt |
| 檔案上傳 | Multer |

```
瀏覽器 ──HTTP──▶ Express 伺服器 ──SSL──▶ 雲端 MySQL
                   ├─ 靜態網頁（Frontend/）
                   ├─ 圖片檔案（/uploads）
                   └─ REST API
```

## 資料庫設計

| 資料表 | 說明 | 主要欄位 |
| --- | --- | --- |
| `user` | 使用者 | `email`（唯一）、`password`、`role`、`credit_score` |
| `category` | 兩層分類 | `category_name`、`parent_id` |
| `sale_item` | 販售商品 | `price`、`status` |
| `rent_item` | 出租商品 | `daily_rent`、`deposit`、`status` |
| `wanted_item` | 徵購 | `price_min`、`price_max`、`status` |
| `wanted_rent_item` | 徵租 | 日租金與押金的上下限、`status` |
| `item_image` | 商品圖片 | `item_id` + `item_type` |
| `chatroom` | 聊天室 | `seller_id`、`buyer_id` |
| `message` | 訊息 | `message_type`、`message_content`、`is_read` |
| `transactions` | 交易 | `item_id` + `item_type`、買賣雙方、金額、`status` |
| `rating` | 評價 | `transaction_id`、`rater_id`、`ratee_id`、`score` |
| `report` / `report_image` | 檢舉與附圖 | `reason`、`status` |
| `notification` | 通知 | `type`、`source_type`、`source_id`、`is_read` |

### 實體關聯圖

```mermaid
erDiagram
    user ||--o{ sale_item : "刊登"
    user ||--o{ rent_item : "刊登"
    user ||--o{ wanted_item : "徵求"
    user ||--o{ wanted_rent_item : "徵求"
    category |o--o{ sale_item : "分類"
    category |o--o{ rent_item : "分類"
    category |o--o{ wanted_item : "分類"
    category |o--o{ wanted_rent_item : "分類"
    user ||--o{ chatroom : "參與"
    chatroom ||--o{ message : "包含"
    user ||--o{ transactions : "買賣"
    transactions ||--o{ rating : "產生"
    transactions |o--o{ report : "被檢舉"
    user ||--o{ report : "檢舉或被檢舉"
    report ||--o{ report_image : "附圖"
    user ||--o{ notification : "接收"
```

### 設計決策

| 問題 | 做法 |
| --- | --- |
| 四種刊登類型的欄位差異大 | 分成四張商品表，避免大量空值欄位；列表查詢以 `UNION ALL` 合併 |
| 圖片與交易需對應四種商品 | 以 `(item_type, item_id)` 建立多型關聯，一致性由應用程式維護 |
| 多人同時預約同一商品 | 在 transaction 中以 `FOR UPDATE` 鎖定商品列並檢查狀態 |
| 預約進度需呈現在對話中 | 預約請求以 JSON 存於訊息內容，記錄狀態與對應的 `transaction_id` |

## 交易流程

### 販售、贈送、徵購

| 動作 | 操作者 | 商品狀態 | 交易狀態 |
| --- | --- | --- | --- |
| 送出預約（或回應徵求） | 買家（徵求時為回應者） | `Open` | `pending` |
| 接受 | 收到請求的一方 | `Reserved` | `confirmed` |
| 取消 | 任一方 | `Open` | `cancelled` |
| 完成 | 買家（徵求時為刊登者） | `Completed` | `completed` |

接受前，請求可被拒絕或撤回。

### 出租、徵租

| 動作 | 操作者 | 商品狀態 |
| --- | --- | --- |
| 接受 | 收到請求的一方 | `Reserved` |
| 確認收到物品（起租） | 承租人 | `Renting` |
| 確認歸還（完成） | 出借人 | 出租商品回到 `Open` 可再出租；徵租刊登變為 `Completed` |

## 信用分數與檢舉

每位使用者起始信用分數為 100。管理員核准檢舉後依原因扣分，**低於 60 分即無法登入**。

| 檢舉原因 | 扣分 |
| --- | --- |
| 釣魚連結 | 25 |
| 惡意不付款或不取貨 | 20 |
| 言語辱罵 | 20 |
| 仿冒與侵權 | 15 |
| 販售違禁品 | 10 |

## API 設計

後端依資源劃分路由；除登入、註冊與公開的商品瀏覽外，皆需 JWT 驗證，管理功能另檢查管理員角色。

| 路由 | 負責功能 |
| --- | --- |
| `/auth` | 註冊、登入 |
| `/items` | 商品刊登、修改、刪除、搜尋、分類 |
| `/api/user` | 個人資料、交易紀錄、評價、檢舉 |
| `/chatroom` | 聊天室、預約、交易與租借狀態 |
| `/message` | 訊息、圖片、未讀數 |
| `/api/notifications` | 通知查詢與已讀 |
| `/admin` | 檢舉審核（限管理員） |

## 專案結構

```
DBMS-114-Group16/
├─ Backend/
│  ├─ item.js              # 伺服器進入點、路由掛載
│  ├─ config/passport.js   # JWT 驗證策略
│  ├─ lib/mysql.js         # MySQL 連線池
│  ├─ middleware/          # 管理員權限檢查
│  ├─ routes/              # API 路由
│  ├─ controllers/         # 商業邏輯與 SQL
│  ├─ uploads/             # 商品、聊天、檢舉圖片
│  └─ campus_trade.dump    # MySQL 資料表結構匯出檔
└─ Frontend/
   ├─ *.html               # 頁面
   ├─ js/                  # 各頁面腳本
   ├─ css/
   └─ assets/
```
