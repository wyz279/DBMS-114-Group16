require('dotenv').config(); // 🌟 必須放在第一行！這是解鎖 .env 保險箱的鑰匙
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
const port = 8080;

app.use(cors());
app.use(express.json());

// ==========================================
// 💡 資料庫連線設定 (現在全部吃 .env 的變數，絕對安全！)
// ==========================================
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD, // 密碼藏在這裡！
  database: process.env.DB_NAME || 'campus_trade_db',
  waitForConnections: true,
  connectionLimit: 10
});

// ==========================================
// 1. 讀取個人資料 (GET)
// ==========================================
app.get('/api/user/:id', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM user WHERE user_id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: '找不到使用者' });
    res.json(rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 2. 更新個人資料 (PUT)
// ==========================================
app.put('/api/user/:id', async (req, res) => {
  try {
    const { username, phone, email } = req.body;
    const userId = req.params.id;

    const [result] = await pool.execute(
      'UPDATE user SET username = ?, phone = ?, email = ? WHERE user_id = ?',
      [username, phone, email, userId]
    );

    if (result.affectedRows === 0) return res.status(404).json({ message: '更新失敗，找不到使用者' });
    
    res.json({ message: '個人資料更新成功！' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 3. 讀取交易清單 (GET)
// ==========================================
app.get('/api/user/:id/transactions', async (req, res) => {
  try {
    const userId = req.params.id;
    const sql = `
      SELECT t.*, i.title as item_name 
      FROM transactions t
      JOIN item i ON t.item_id = i.item_id
      WHERE t.buyer_id = ? OR t.seller_id = ?
      ORDER BY t.created_at DESC
    `;
    const [rows] = await pool.execute(sql, [userId, userId]);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 啟動伺服器
app.listen(port, () => {
  console.log(`API Server 運行中：http://localhost:${port}`);
});