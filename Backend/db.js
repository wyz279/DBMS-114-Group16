// db.js (ESM 現代版)
import 'dotenv/config'; // 🌟 取代 require('dotenv').config()
import mysql from 'mysql2/promise';

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'campus_trade_db',
  waitForConnections: true,
  connectionLimit: 10
});

export default pool; // 🌟 取代 module.exports = pool