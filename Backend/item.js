import express from "express";
import fs from "fs";
import cors from "cors"; 
import passport from "passport";
import { initPassport } from "./config/passport.js";
import itemRoutes from "./routes/itemRoutes.js";
import authRoutes from "./routes/authRoutes.js"; 
import userRoutes from "./routes/userRoutes.js"; // 個人頁面
import chatroomRoutes from "./routes/chatroomRoutes.js"; // 聊天室
import messageRoutes from "./routes/messageRoutes.js"; // 訊息
import adminRoutes from "./routes/adminRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js"; // 通知系統

const app = express();
const port = 3000;

// 基礎設定
app.use(express.json());
app.use(cors()); 

// 初始化Passport
initPassport(passport);
app.use(passport.initialize());

// 靜態資源與資料夾檢查
app.use('/uploads', express.static('uploads'));
app.use(express.static('public'));
if (!fs.existsSync('uploads/')) fs.mkdirSync('uploads/');

// --- 路由掛載 ---
app.use("/items", itemRoutes);         // 商品路由
app.use("/auth", authRoutes);          // 登入註冊路由 
app.use("/api/user", userRoutes);      // 個人頁面路由 
app.use("/chatroom", chatroomRoutes); // 聊天室路由
app.use("/message", messageRoutes); // 訊息路由
app.use("/admin", adminRoutes); // 管理員專用路徑
app.use("/api/notifications", notificationRoutes);

app.listen(port, () => {
  console.log(`伺服器已啟動：http://localhost:${port} `);
});