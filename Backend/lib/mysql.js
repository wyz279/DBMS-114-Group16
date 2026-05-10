import 'dotenv/config'; 
import mysql2 from "mysql2/promise";
import fs from "fs";
import path from "path";

const access = {
  host: process.env.DB_HOST || "localhost",
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "campus_trade",
  ssl: {
    ca: fs.readFileSync(path.join(process.cwd(), "ca.pem")),
  },
  waitForConnections: true,
  connectionLimit: 10
};

const mysqlConnectionPool = mysql2.createPool(access);

mysqlConnectionPool.getConnection()
  .then(conn => {
    console.log("成功連線至資料庫！");
    conn.release();
  })
  .catch(err => {
    console.error("連線失敗：", err.message);
  });

export default mysqlConnectionPool;