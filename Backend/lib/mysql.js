/* /lib/mysql.js */
import mysql2 from "mysql2/promise";
import dotenv from "dotenv"; // 1. 引入 dotenv

dotenv.config(); // 2. 載入 .env 檔案內容

const access = {
  host: process.env.DB_HOST || "localhost",    // 使用 process.env 讀取
  user: process.env.DB_USER,                   // 對應 .env 裡的 DB_USER
  password: process.env.DB_PASSWORD,           // 對應 .env 裡的 DB_PASSWORD
  database: process.env.DB_NAME,               // 對應 .env 裡的 DB_NAME
};
const mysqlConnectionPool = mysql2.createPool(access);

export default mysqlConnectionPool;

// 在 mysql.js 最下方暫時加入這段測試
mysqlConnectionPool.getConnection()
  .then(connection => {
    console.log("✅ Database connection successful!");
    connection.release(); // 釋放連線
  })
  .catch(err => {
    console.error("❌ Database connection failed:", err.message);
  });