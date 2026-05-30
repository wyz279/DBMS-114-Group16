// routes/userRoutes.js
import express from 'express';
import pool from '../lib/mysql.js';

const router = express.Router();

// [GET] 取得個人資料 (進化版：自動計算平均評分！)
router.get('/:id', async (req, res) => {
  try {
    const userId = req.params.id;
    // 使用子查詢同時抓取使用者資料，並計算 rating 表中該使用者的平均分數 (AVG) 與評分總數 (COUNT)
    const sql = `
      SELECT 
        u.*, 
        (SELECT AVG(score) FROM rating WHERE ratee_id = u.user_id) AS avg_rating,
        (SELECT COUNT(*) FROM rating WHERE ratee_id = u.user_id) AS rating_count
      FROM user u 
      WHERE u.user_id = ?
    `;
    
    const [rows] = await pool.execute(sql, [userId]);
    
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const userData = rows[0];
    // 處理數值：如果沒人評分就給 0.0，並取小數點後一位
    userData.avg_rating = userData.avg_rating ? parseFloat(userData.avg_rating).toFixed(1) : "0.0";

    res.json(userData);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [PUT] 更新個人資料 (含簡介與頭像)
router.put('/:id', async (req, res) => {
  try {
    const { username, nickname, phone, email, bio, avatar_url } = req.body;
    const [result] = await pool.execute(
      'UPDATE user SET username = ?, nickname = ?, phone = ?, email = ?, bio = ?, avatar_url = ? WHERE user_id = ?',
      [username, nickname, phone, email, bio, avatar_url, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'Update failed, user not found' });
    res.json({ success: true, message: 'Profile updated successfully!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 取得使用者收到的評價紀錄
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

// [GET] 取得個人的上架商品 (整合四張子表)
router.get('/:id/items', async (req, res) => {
  try {
    const userId = req.params.id;
    // 🌟 確保每一條 SELECT 都有拿 image_url
    const sql = `
      SELECT item_id, title, price as display_price, 'sale' as item_type, status, create_date, image_url FROM sale_item WHERE user_id = ?
      UNION ALL
      SELECT item_id, title, daily_rent as display_price, 'rent' as item_type, status, create_date, image_url FROM rent_item WHERE user_id = ?
      UNION ALL
      SELECT item_id, title, price_max as display_price, 'wanted' as item_type, 'Open' as status, create_date, image_url FROM wanted_item WHERE user_id = ?
      UNION ALL
      SELECT item_id, title, daily_rent_max as display_price, 'wanted_rent' as item_type, 'Open' as status, create_date, image_url FROM wanted_rent_item WHERE user_id = ?
      ORDER BY create_date DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId, userId, userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 取得個人的交易紀錄 (聯集查詢商品名稱)
router.get('/:id/transactions', async (req, res) => {
  try {
    const userId = req.params.id;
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

// [POST] 確認交易完成 (雙方確認機制)
router.post('/transaction/:t_id/confirm', async (req, res) => {
    try {
        const { userId } = req.body; 
        const t_id = req.params.t_id;

        const [transactions] = await pool.execute('SELECT * FROM transactions WHERE transaction_id = ?', [t_id]);
        if (transactions.length === 0) return res.status(404).json({ success: false, message: "Transaction not found" });

        const t = transactions[0];
        let updateSql = "";

        // 判斷點擊者為買家或賣家
        if (t.seller_id == userId) {
            updateSql = 'UPDATE transactions SET seller_confirmed = 1 WHERE transaction_id = ?';
        } else if (t.buyer_id == userId) {
            updateSql = 'UPDATE transactions SET buyer_confirmed = 1 WHERE transaction_id = ?';
        } else {
            return res.status(403).json({ success: false, message: "Unauthorized: You are not part of this transaction" });
        }

        await pool.execute(updateSql, [t_id]);

        // 重新讀取交易狀態，檢查是否雙方皆已確認
        const [updated] = await pool.execute('SELECT * FROM transactions WHERE transaction_id = ?', [t_id]);
        const ut = updated[0];

        if (ut.seller_confirmed === 1 && ut.buyer_confirmed === 1) {
            // 雙方確認後，將交易狀態設為已完成
            await pool.execute('UPDATE transactions SET status = "completed" WHERE transaction_id = ?', [t_id]);
            
            // 同步更新商品表狀態
            if (ut.item_type === 'sale') {
                await pool.execute('UPDATE sale_item SET status = "Completed" WHERE item_id = ?', [ut.item_id]);
            } else if (ut.item_type === 'rent') {
                await pool.execute('UPDATE rent_item SET status = "Completed" WHERE item_id = ?', [ut.item_id]);
            }

            return res.json({ success: true, message: "Transaction completed successfully!" });
        }

        res.json({ success: true, message: "Confirmation recorded. Waiting for the other party." });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// [POST] 新增評價
router.post('/rating', async (req, res) => {
  try {
    const { transaction_id, rater_id, ratee_id, score, comment } = req.body;
    const sql = `INSERT INTO rating (transaction_id, rater_id, ratee_id, score, comment) VALUES (?, ?, ?, ?, ?)`;
    await pool.execute(sql, [transaction_id, rater_id, ratee_id, score, comment]);
    
    res.json({ success: true, message: 'Rating submitted successfully!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [POST] 提交檢舉案件 (預設狀態為 pending)
router.post('/report', async (req, res) => {
  try {
    const { reporter_id, reported_user_id, transaction_id, reason, comment } = req.body;
    const sql = `INSERT INTO report (reporter_id, reported_user_id, transaction_id, reason, comment, status) VALUES (?, ?, ?, ?, ?, 'pending')`;
    await pool.execute(sql, [reporter_id, reported_user_id, transaction_id, reason, comment]);
    
    res.json({ success: true, message: 'Report submitted successfully. Waiting for review.' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;