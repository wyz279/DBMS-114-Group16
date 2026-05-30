import db from "../lib/mysql.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

// ========================================
// 1. 註冊帳號 (結合密碼加密 + async/await)
// ========================================
export const signup = async (req, res) => {
    console.log("收到的註冊 req.body:", req.body);
    try {
        const { username, nickname, campusEmail, password } = req.body;

        if (!username || !nickname || !campusEmail || !password) {
            return res.status(400).json({ success: false, message: "Missing required fields" });
        }

        // 💡 安全升級：使用 bcrypt 對密碼進行 10 次鹽值加密，不存明碼到資料庫
        const hashedPassword = await bcrypt.hash(password, 10);

        // 💡 異步寫法：使用 await 執行資料庫寫入，並對齊資料庫欄位 (username, nickname, email, password, role)
        const sql = "INSERT INTO user (username, nickname, email, password, role) VALUES (?, ?, ?, ?, ?)";
        await db.query(sql, [username, nickname, campusEmail, hashedPassword, "user"]);
        
        res.json({ success: true, message: "User registered successfully" });
    } catch (err) {
        console.error("Signup Database Error:", err.message);
        res.status(500).json({ success: false, message: "Database error: " + err.message });
    }
};

// ========================================
// 2. 登入帳號 (結合安全驗證 + 欄位對齊 + 簽發 JWT)
// ========================================
export const login = async (req, res) => {
    console.log("收到的登入 req.body:", req.body);
    try {
        // 💡 欄位對齊：配合前端發送的 { email, password }，解構出對應的 key
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ success: false, message: "Email and password are required" });
        }

        // 💡 異步寫法：改用 await 撈取資料庫
        const sql = "SELECT * FROM user WHERE email = ?";
        const [results] = await db.query(sql, [email]);

        if (results.length > 0) {
            const user = results[0];

            // 💡 安全驗證：利用 bcrypt 比對前端輸入的明碼與資料庫裡的加密密碼
            const match = await bcrypt.compare(password, user.password);
            if (!match) {
                return res.status(401).json({ success: false, message: "Invalid email or password" });
            }

            // 💡 簽發認證 Token：把 user_id 打包進 payload，留給 passport.js 或後續 API 認證
            // 注意：如果妳資料庫的使用者 ID 欄位叫 id，請將 user.user_id 改為 user.id
            const token = jwt.sign(
                { _id: user.user_id || user.id, role: user.role }, 
                process.env.PASSPORT_SECRET || "your_fallback_secret", // 密鑰
                { expiresIn: "1h" } // 有效期 1 小時
            );

            // 安全考量：絕對不要回傳密碼、雜湊值到前端瀏覽器
            delete user.password;

            // 回傳成功狀態、Token 與使用者資訊
            console.log("登入成功，發送 Token 中...");
            res.json({ 
                success: true, 
                message: "Login successful", 
                token, 
                user 
            });
        } else {
            res.status(401).json({ success: false, message: "Invalid email or password" });
        }
    } catch (err) {
        console.error("Login Database Error:", err.message);
        res.status(500).json({ success: false, message: "Database error: " + err.message });
    }
};