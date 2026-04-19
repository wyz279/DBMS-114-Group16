// routes/userRoutes.js (這是能在妳的 package.json 下執行的版本！)
import express from 'express';
import pool from '../db.js'; // 🌟 記得這裡要加 .js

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

export default router; // 🌟 這是 ESM 的導出方式