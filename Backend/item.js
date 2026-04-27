//只負責全域設定與啟動
import express from "express";
import fs from "fs";
import itemRoutes from "./routes/itemRoutes.js";
import authRoutes from "./routes/authRoutes.js";

const app = express();

// 基礎設定
app.use(express.json());

// CORS 設定
app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

// 靜態資源與資料夾檢查
app.use('/uploads', express.static('uploads'));
app.use(express.static('public'));
if (!fs.existsSync('uploads/')) fs.mkdirSync('uploads/');

// --- 路由掛載 ---
app.use("/items", itemRoutes);
app.use("/auth", authRoutes);

app.listen(3000, () => console.log("✅ Server running on port 3000"));