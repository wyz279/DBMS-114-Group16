// item.js (整合版)
import express from "express";
import fs from "fs";
import cors from "cors"; // 引入更專業的 cors 套件
import itemRoutes from "./routes/itemRoutes.js";
import userRoutes from "./routes/userRoutes.js"; // 引入路由

const app = express();
const port = 3000; 

// 基礎設定
app.use(express.json());
app.use('/uploads', express.static('uploads'));
app.use(express.static('public'));

// 用 cors() 取代同學原本落落長的手動設定，更安全又乾淨！
app.use(cors());

// 確保 uploads 資料夾存在
if (!fs.existsSync('uploads/')) fs.mkdirSync('uploads/');

// --- 路由掛載 ---
app.use("/items", itemRoutes);         //項目路由
app.use("/api/user", userRoutes);      // 使用者路由

app.listen(port, () => {
  console.log(`伺服器已啟動：http://localhost:${port} `);
});