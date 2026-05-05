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

// [PUT] 更新個人資料 (完整版)
router.put('/:id', async (req, res) => {
  try {
    // 把 bio 跟 avatar_url 也接進來
    const { username, phone, email, bio, avatar_url } = req.body;
    
    // 更新資料庫的 SQL 也要加上這兩個欄位
    const [result] = await pool.execute(
      'UPDATE user SET username = ?, phone = ?, email = ?, bio = ?, avatar_url = ? WHERE user_id = ?',
      [username, phone, email, bio, avatar_url, req.params.id]
    );
    
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: '更新失敗' });
    res.json({ success: true, message: '個人資料更新成功！' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 讀取個人的收到的所有評價
router.get('/:id/ratings', async (req, res) => {
  try {
    const userId = req.params.id;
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
      UNION ALL
      SELECT item_id, title, daily_rent_max as display_price, 'wanted_rent' as item_type, 'Open' as status, create_date FROM wanted_rent_item WHERE user_id = ?
      ORDER BY create_date DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId, userId, userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 讀取個人的交易紀錄 (包含對應的商品名稱)
router.get('/:id/transactions', async (req, res) => {
  try {
    const userId = req.params.id;
    // 終極魔法：用 LEFT JOIN 一次查四張表，誰有名字就抓誰的！
    const sql = `
      SELECT t.*, 
        COALESCE(s.title, r.title, w.title, wr.title) AS item_name
      FROM transactions t
      LEFT JOIN sale_item s ON t.item_id = s.item_id AND t.item_type = 'sale'
      LEFT JOIN rent_item r ON t.item_id = r.item_id AND t.item_type = 'rent'
      LEFT JOIN wanted_item w ON t.item_id = w.item_id AND t.item_type = 'wanted'
      LEFT JOIN wanted_rent_item wr ON t.item_id = wr.item_id AND t.item_type = 'wanted_rent'
      WHERE t.buyer_id = ? OR t.seller_id = ?
      ORDER BY t.created_at DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [POST] 點擊確認交易按鈕
router.post('/transaction/:t_id/confirm', async (req, res) => {
    try {
        const { userId } = req.body; 
        const t_id = req.params.t_id;

        const [transactions] = await pool.execute('SELECT * FROM transactions WHERE transaction_id = ?', [t_id]);
        if (transactions.length === 0) return res.status(404).json({ message: "找不到這筆交易！" });

        const t = transactions[0];
        let updateSql = "";

        if (t.seller_id == userId) {
            updateSql = 'UPDATE transactions SET seller_confirmed = 1 WHERE transaction_id = ?';
        } else if (t.buyer_id == userId) {
            updateSql = 'UPDATE transactions SET buyer_confirmed = 1 WHERE transaction_id = ?';
        } else {
            return res.status(403).json({ message: "系統發現妳不是這筆交易的人喔！" });
        }

        await pool.execute(updateSql, [t_id]);

        // 檢查是不是雙方都確認了
        const [updated] = await pool.execute('SELECT * FROM transactions WHERE transaction_id = ?', [t_id]);
        const ut = updated[0];

        if (ut.seller_confirmed === 1 && ut.buyer_confirmed === 1) {
            await pool.execute('UPDATE transactions SET status = "completed" WHERE transaction_id = ?', [t_id]);
            
            // 更新四種子表的狀態
            if (ut.item_type === 'sale') {
                await pool.execute('UPDATE sale_item SET status = "Completed" WHERE item_id = ?', [ut.item_id]);
            } else if (ut.item_type === 'rent') {
                await pool.execute('UPDATE rent_item SET status = "Completed" WHERE item_id = ?', [ut.item_id]);
            }
            // (wanted 和 wanted_rent 依此類推，如果狀態設計有 Completed 的話)

            return res.json({ success: true, message: "雙方皆已確認，交易圓滿達成！" });
        }

        res.json({ success: true, message: "已收到您的確認，等待對方確認中～" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// [POST] 新增一筆評價
router.post('/rating', async (req, res) => {
  try {
    // 從前端接收評價所需的資料
    const { transaction_id, rater_id, ratee_id, score, comment } = req.body;
    
    // 寫入 rating 資料表
    const sql = `INSERT INTO rating (transaction_id, rater_id, ratee_id, score, comment) VALUES (?, ?, ?, ?, ?)`;
    await pool.execute(sql, [transaction_id, rater_id, ratee_id, score, comment]);
    
    res.json({ success: true, message: '評價成功送出！' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router; // 🌟 這是 ESM 的導出方式