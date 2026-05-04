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

// 產生驗證碼的 API (範例邏輯)
router.post('/transaction/:t_id/verify', async (req, res) => {
  // 1. 隨機產生 4 位數
  const vCode = Math.floor(1000 + Math.random() * 9000); 
  // 2. 更新到資料庫該筆交易中
  await pool.execute('UPDATE transactions SET verification_code = ? WHERE transaction_id = ?', [vCode, req.params.t_id]);
  res.json({ message: "驗證碼已產生！", code: vCode });
});

// [POST] 驗證並完成交易 (買家輸入驗證碼)
router.post('/transaction/:t_id/complete', async (req, res) => {
  try {
    const { inputCode } = req.body; // 前端傳來的買家輸入數字
    const t_id = req.params.t_id;

    // 1. 去資料庫抓出這筆交易的正確驗證碼與 item_id
    const [rows] = await pool.execute('SELECT verification_code, item_id FROM transactions WHERE transaction_id = ?', [t_id]);
    
    if (rows.length === 0 || rows[0].verification_code !== parseInt(inputCode)) {
      return res.status(400).json({ message: "驗證碼錯誤，請重新核對！" });
    }

    // 2. 驗證成功！更新交易狀態為 'completed' (已完成)
    await pool.execute('UPDATE transactions SET status = "completed" WHERE transaction_id = ?', [t_id]);
    
    // 3. 同步把商品狀態更新為 'sold' (已售出)
    await pool.execute('UPDATE item SET status = "sold" WHERE item_id = ?', [rows[0].item_id]);

    res.json({ success: true, message: "交易圓滿成功！商品已標示為售出！" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router; // 🌟 這是 ESM 的導出方式