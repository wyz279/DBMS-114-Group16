// server.js
const express = require('express');
const cors = require('cors');
const userRoutes = require('./routes/userRoutes'); // 🌟 引入拆分出去的路由

const app = express();
const port = 8080;

app.use(cors());
app.use(express.json());

// 🌟 重點：把所有 /api/user 開頭的請求都交給 userRoutes 處理
app.use('/api/user', userRoutes);

app.listen(port, () => {
  console.log(`🚀 伺服器已啟動：http://localhost:${port}`);
});