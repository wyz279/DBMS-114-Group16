/* Backend/lib/mysql.js */
import 'dotenv/config'; 
import mysql2 from "mysql2/promise";

const access = {
  // 🌟 這裡保留了 db.js 的好習慣：有預設值比較安全！
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "campus_trade_db",
  waitForConnections: true,
  connectionLimit: 10
};

const mysqlConnectionPool = mysql2.createPool(access);

// 測試連線（這部分是學妹加的，我們留著確認狀態喵！）
mysqlConnectionPool.getConnection()
  .then(conn => {
    console.log("✅ 資料庫連線成功！");
    conn.release();
  })
  .catch(err => console.error("❌ 連線失敗：", err.message));

export default mysqlConnectionPool;