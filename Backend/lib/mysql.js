import 'dotenv/config'; 
import mysql2 from "mysql2/promise";

const access = {
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "campus_trade",
  waitForConnections: true,
  connectionLimit: 10
};

const mysqlConnectionPool = mysql2.createPool(access);

mysqlConnectionPool.getConnection()
  .then(conn => {
    console.log("資料庫連線成功！");
    conn.release();
  })
  .catch(err => console.error("連線失敗：", err.message));

export default mysqlConnectionPool;