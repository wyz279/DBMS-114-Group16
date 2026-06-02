// routes/userRoutes.js
import express from 'express';
import pool from '../lib/mysql.js';
import passport from "passport";
import fs from 'fs';
import path from 'path';

const router = express.Router();

// [GET] 取得個人資料 (自動計算平均評分與評分總數！)
router.get('/:id', passport.authenticate("jwt", { session: false }), async (req, res) => {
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
    delete userData.password; // 移除密碼
    // 處理數值：如果沒人評分就給 0.0，並取小數點後一位
    userData.avg_rating = userData.avg_rating ? parseFloat(userData.avg_rating).toFixed(1) : "0.0";

    res.json(userData);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [PUT] 更新個人資料 (含簡介與頭像)
router.put('/:id', passport.authenticate("jwt", { session: false }), async (req, res) => {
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
router.get('/:id/ratings', passport.authenticate("jwt", { session: false }), async (req, res) => {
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
router.get('/:id/items', passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const userId = req.params.id;
    // 將圖片欄位 alias 為 image_url 以配合前端
    const sql = `
      SELECT
        si.item_id, si.title, si.price AS display_price,
        NULL AS p_min, si.price AS p_max, NULL AS p3_min, NULL AS p3_max,
        'sale' AS item_type, si.status, si.create_date,
        (SELECT image_file FROM item_image WHERE item_id = si.item_id AND item_type = 'sale' ORDER BY image_id ASC LIMIT 1) AS image_url
      FROM sale_item si WHERE si.user_id = ?
      UNION ALL
      SELECT
        ri.item_id, ri.title, ri.daily_rent AS display_price,
        NULL AS p_min, ri.daily_rent AS p_max, NULL AS p3_min, NULL AS p3_max,
        'rent' AS item_type, ri.status, ri.create_date,
        (SELECT image_file FROM item_image WHERE item_id = ri.item_id AND item_type = 'rent' ORDER BY image_id ASC LIMIT 1) AS image_url
      FROM rent_item ri WHERE ri.user_id = ?
      UNION ALL
      SELECT
        wi.item_id, wi.title, wi.price_max AS display_price,
        wi.price_min AS p_min, wi.price_max AS p_max, NULL AS p3_min, NULL AS p3_max,
        'wanted' AS item_type, wi.status, wi.create_date,
        NULL AS image_url
      FROM wanted_item wi WHERE wi.user_id = ?
      UNION ALL
      SELECT
        wri.item_id, wri.title, wri.daily_rent_max AS display_price,
        wri.daily_rent_min AS p_min, wri.daily_rent_max AS p_max,
        wri.deposit_min AS p3_min, wri.deposit_max AS p3_max,
        'wanted_rent' AS item_type, wri.status, wri.create_date,
        NULL AS image_url
      FROM wanted_rent_item wri WHERE wri.user_id = ?
      ORDER BY create_date DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId, userId, userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 取得個人的交易紀錄 (聯集查詢商品名稱)
router.get('/:id/transactions', passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const userId = req.params.id;
    const sql = `
      SELECT t.*,
        COALESCE(si.title, ri.title, wi.title, wri.title) AS item_name,
        u_b.nickname AS buyer_name,
        u_s.nickname AS seller_name,
        (SELECT COUNT(*) FROM rating WHERE transaction_id = t.transaction_id AND rater_id = ?) AS has_reviewed,
        (SELECT rating_id FROM rating WHERE transaction_id = t.transaction_id AND rater_id = ? LIMIT 1) AS my_rating_id,
        (SELECT score   FROM rating WHERE transaction_id = t.transaction_id AND rater_id = ? LIMIT 1) AS my_rating_score,
        (SELECT comment FROM rating WHERE transaction_id = t.transaction_id AND rater_id = ? LIMIT 1) AS my_rating_comment
      FROM transactions t
      LEFT JOIN sale_item     si  ON t.item_id = si.item_id  AND t.item_type = 'sale'
      LEFT JOIN rent_item     ri  ON t.item_id = ri.item_id  AND t.item_type = 'rent'
      LEFT JOIN wanted_item   wi  ON t.item_id = wi.item_id  AND t.item_type = 'wanted'
      LEFT JOIN wanted_rent_item wri ON t.item_id = wri.item_id AND t.item_type = 'wanted_rent'
      LEFT JOIN user u_b ON t.buyer_id  = u_b.user_id
      LEFT JOIN user u_s ON t.seller_id = u_s.user_id
      WHERE t.buyer_id = ? OR t.seller_id = ?
      ORDER BY t.created_at DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId, userId, userId, userId, userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [GET] 取得使用者收到的評價（含角色資訊）
router.get('/:id/reviews', passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const userId = req.params.id;
    const sql = `
      SELECT r.rating_id, r.score, r.comment, r.rating_time, r.transaction_id,
        u.nickname AS rater_name, u.avatar_url AS rater_avatar,
        t.transaction_type, t.buyer_id, t.seller_id,
        COALESCE(si.title, ri.title, wi.title, wri.title) AS item_name,
        CASE WHEN t.buyer_id = ? THEN 'buyer' ELSE 'seller' END AS my_role
      FROM rating r
      JOIN user u ON r.rater_id = u.user_id
      JOIN transactions t ON r.transaction_id = t.transaction_id
      LEFT JOIN sale_item     si  ON t.item_id = si.item_id  AND t.item_type = 'sale'
      LEFT JOIN rent_item     ri  ON t.item_id = ri.item_id  AND t.item_type = 'rent'
      LEFT JOIN wanted_item   wi  ON t.item_id = wi.item_id  AND t.item_type = 'wanted'
      LEFT JOIN wanted_rent_item wri ON t.item_id = wri.item_id AND t.item_type = 'wanted_rent'
      WHERE r.ratee_id = ?
      ORDER BY r.rating_time DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId]);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [POST] 確認交易完成 (雙方確認機制)
router.post('/transaction/:t_id/confirm', passport.authenticate("jwt", { session: false }), async (req, res) => {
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

// [PUT] 編輯評價
router.put('/rating/:rating_id', passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const { rating_id } = req.params;
    const { score, comment, rater_id } = req.body;
    // 確認是本人的評價
    const [check] = await pool.execute(`SELECT rating_id FROM rating WHERE rating_id = ? AND rater_id = ?`, [rating_id, rater_id]);
    if (check.length === 0) return res.status(403).json({ success: false, message: 'Not authorized' });
    await pool.execute(`UPDATE rating SET score = ?, comment = ? WHERE rating_id = ?`, [score, comment, rating_id]);
    res.json({ success: true, message: 'Rating updated successfully!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [POST] 新增評價
router.post('/rating', passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const { transaction_id, rater_id, ratee_id, score, comment } = req.body;
    
    // 1. 寫入評價資料表
    const sql = `INSERT INTO rating (transaction_id, rater_id, ratee_id, score, comment) VALUES (?, ?, ?, ?, ?)`;
    const [result] = await pool.execute(sql, [transaction_id, rater_id, ratee_id, score, comment]);
    const ratingId = result.insertId;
    
    // 2. 自動寄送通知給「收到評價的人」
    const notifSql = `
      INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id) 
      VALUES (?, 'rating_received', 'New Rating Received', 'Someone has left a new rating for your transaction.', FALSE, 'Rating', ?)
    `;
    await pool.execute(notifSql, [ratee_id, ratingId]);
    
    res.json({ success: true, message: 'Rating submitted successfully!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [POST] 提交檢舉案件 (含多張圖片儲存功能)
router.post('/report', passport.authenticate("jwt", { session: false }), async (req, res) => {
  const connection = await pool.getConnection(); 
  try {
    const { reporter_id, reported_user_id, transaction_id, reason, comment, images } = req.body;
    
    await connection.beginTransaction();

    // 1. 寫入主檢舉表 (report)
    const sql = `INSERT INTO report (reporter_id, reported_user_id, transaction_id, reason, comment, status) VALUES (?, ?, ?, ?, ?, 'pending')`;
    const [result] = await connection.execute(sql, [reporter_id, reported_user_id, transaction_id, reason, comment]);
    const reportId = result.insertId;
    
    // 2. 處理圖片 (如果有傳送 images 陣列)
    if (images && Array.isArray(images) && images.length > 0) {
        for (let i = 0; i < images.length; i++) {
            // 解析 Base64
            const base64Data = images[i].replace(/^data:image\/\w+;base64,/, "");
            const buffer = Buffer.from(base64Data, 'base64');
            
            // 產生唯一檔名並寫入 uploads 資料夾
            const filename = `report_${reportId}_${Date.now()}_${i}.jpg`;
            const filepath = path.join('uploads', filename);
            fs.writeFileSync(filepath, buffer);
            
            // 寫入 report_image 資料表
            await connection.execute(`INSERT INTO report_image (report_id, image_url) VALUES (?, ?)`, [reportId, filename]);
        }
    }

    // 3. 發送受理通知給檢舉人
    const notifSql = `
      INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id) 
      VALUES (?, 'report_submitted', 'Report Submitted', 'Your report has been submitted successfully and is awaiting admin review.', FALSE, 'Report', ?)
    `;
    await connection.execute(notifSql, [reporter_id, reportId]);
    
    await connection.commit();
    res.json({ success: true, message: 'Report submitted successfully. Waiting for review.' });

  } catch (error) {
    await connection.rollback();
    res.status(500).json({ success: false, error: error.message });
  } finally {
    connection.release();
  }
});

// [GET] 取得使用者的信用扣分紀錄
router.get('/:id/violations', passport.authenticate("jwt", { session: false }), async (req, res) => {
    try {
        const sql = `
            SELECT reason, reported_time 
            FROM report 
            WHERE reported_user_id = ? AND status = 'approve' 
            ORDER BY reported_time DESC
        `;
        const [rows] = await pool.execute(sql, [req.params.id]);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;