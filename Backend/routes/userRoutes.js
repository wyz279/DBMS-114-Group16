// routes/userRoutes.js (這是能在妳的 package.json 下執行的版本！)
import express from 'express';
import pool from '../lib/mysql.js';

const router = express.Router();

// [GET] 讀取個人資料
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM user WHERE user_id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: '找不到使用者' });
    res.json(rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// [PUT] 更新個人資料
router.put('/:id', async (req, res) => {
  try {
    const { username, phone, email } = req.body;
    const [result] = await pool.execute(
      'UPDATE user SET username = ?, phone = ?, email = ? WHERE user_id = ?',
      [username, phone, email, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: '更新失敗' });
    res.json({ message: '個人資料更新成功！' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// 個人頁面進階功能
// [GET] 1. 讀取個人的交易紀錄 (包含買與賣)
router.get('/:id/transactions', async (req, res) => {
  try {
    const userId = req.params.id;
    // 撈出此人參與過的所有交易（不論是當賣家還是買家）
    const sql = `
      SELECT * FROM transactions 
      WHERE seller_id = ? OR buyer_id = ?
      ORDER BY transaction_id DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 2. 讀取個人的收到的所有評價 (根據我們昨天對齊的 ERD 架構！)
router.get('/:id/ratings', async (req, res) => {
  try {
    const userId = req.params.id;
    // 去 rating 表撈受評者(ratee_id)是自己的評價，順便 Join 出是誰給的評(rater_id)
    const sql = `
      SELECT r.rating_id, r.score, r.comment, r.rating_time, u.username AS rater_name
      FROM rating r
      JOIN user u ON r.rater_id = u.user_id
      WHERE r.ratee_id = ?
      ORDER BY r.rating_time DESC
    `;
    const [rows] = await pool.execute(sql, [userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 3. 讀取個人的上架商品 (小捷徑)
// 在 itemController.js 已經寫好可以根據 user_id 篩選的邏輯了
// 但為了讓你的 /api/user 路由完整，我們在這邊也補一個專屬的導向！
router.get('/:id/items', async (req, res) => {
  try {
    const userId = req.params.id;
    // 直接去 item 表撈這個人上架的所有東西
    const sql = `
      SELECT * FROM item 
      WHERE owner_id = ? 
      ORDER BY create_date DESC
    `;
    const [rows] = await pool.execute(sql, [userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    // 萬一 item 表的結構有被改成別的（如 rent_item），會回傳錯誤，到時候前端直接 call /items?user_id=123 即可
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 讀取交易清單
router.get('/:id/transactions', async (req, res) => {
  try {
    const sql = `
      SELECT t.*, i.title as item_name 
      FROM transactions t
      JOIN item i ON t.item_id = i.item_id
      WHERE t.buyer_id = ? OR t.seller_id = ?
      ORDER BY t.created_at DESC`;
    const [rows] = await pool.execute(sql, [req.params.id, req.params.id]);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// [POST] 點擊確認交易按鈕 (取代原本的 /complete)
router.post('/transaction/:t_id/confirm', async (req, res) => {
    try {
        const { userId } = req.body; // 從前端傳來是誰在按按鈕
        const t_id = req.params.t_id;

        // 1. 抓出交易資料
        const [transactions] = await pool.execute('SELECT * FROM transactions WHERE transaction_id = ?', [t_id]);
        if (transactions.length === 0) return res.status(404).json({ message: "找不到這筆交易！" });

        const t = transactions[0];
        let updateSql = "";

        // 2. 根據 userId 判斷是賣家還是買家，更新對應欄位
        if (t.seller_id == userId) {
            updateSql = 'UPDATE transactions SET seller_confirmed = 1 WHERE transaction_id = ?';
        } else if (t.buyer_id == userId) {
            updateSql = 'UPDATE transactions SET buyer_confirmed = 1 WHERE transaction_id = ?';
        } else {
            return res.status(403).json({ message: "系統發現妳不是這筆交易的人喔！" });
        }

        await pool.execute(updateSql, [t_id]);

        // 3. 檢查是不是雙方都確認了
        const [updated] = await pool.execute('SELECT * FROM transactions WHERE transaction_id = ?', [t_id]);
        const ut = updated[0];

        if (ut.seller_confirmed === 1 && ut.buyer_confirmed === 1) {
            // 雙方都確認完成，更新交易狀態為 completed
            await pool.execute('UPDATE transactions SET status = "completed" WHERE transaction_id = ?', [t_id]);
            
            // 也要去對應的商品表把狀態改掉！(假設是 sale 類別)
            if (ut.item_type === 'sale') {
                await pool.execute('UPDATE sale_item SET status = "Completed" WHERE item_id = ?', [ut.item_id]);
            } else if (ut.item_type === 'rent') {
                await pool.execute('UPDATE rent_item SET status = "Completed" WHERE item_id = ?', [ut.item_id]);
            }
            return res.json({ success: true, message: "雙方皆已確認，交易圓滿達成！" });
        }

        res.json({ success: true, message: "已收到您的確認，等待對方確認中～" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// [GET] 讀取個人的上架商品 (整合四張子表)
router.get('/:id/items', async (req, res) => {
  try {
    const userId = req.params.id;
    const sql = `
      SELECT item_id, title, price as display_price, 'sale' as item_type, status, create_date FROM sale_item WHERE user_id = ?
      UNION ALL
      SELECT item_id, title, daily_rent as display_price, 'rent' as item_type, status, create_date FROM rent_item WHERE user_id = ?
      UNION ALL
      SELECT item_id, title, price_max as display_price, 'wanted' as item_type, 'Open' as status, create_date FROM wanted_item WHERE user_id = ?
      ORDER BY create_date DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId, userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router; // 🌟 這是 ESM 的導出方式