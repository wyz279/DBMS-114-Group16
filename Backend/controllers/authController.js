import db from "../lib/mysql.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

// ========================================
// 1. 註冊帳號
// ========================================
export const signup = async (req, res) => {
    console.log("收到的註冊 req.body:", req.body);
    try {
        const { username, nickname, campusEmail, password } = req.body;

        if (!username || !nickname || !campusEmail || !password) {
            return res.status(400).json({ success: false, message: "Missing required fields" });
        }

        if (!campusEmail.endsWith('@nccu.edu.tw')) {
            return res.status(400).json({ success: false, message: "Email must be an NCCU email address (@nccu.edu.tw)" });
        }

        // 安全升級：使用 bcrypt 對密碼進行 10 次鹽值加密
        const hashedPassword = await bcrypt.hash(password, 10);

        // 🌟 預設給予 100 分信用分數與 user 權限 (保留我們的新邏輯)
        const sql = "INSERT INTO user (username, nickname, email, password, role, credit_score) VALUES (?, ?, ?, ?, ?, ?)";
        await db.query(sql, [username, nickname, campusEmail, hashedPassword, "user", 100]);
        
        res.json({ success: true, message: "User registered successfully" });
    } catch (err) {
        console.error("Signup Database Error:", err.message);
        res.status(500).json({ success: false, message: "Database error: " + err.message });
    }
};

// ========================================
// 2. 登入帳號 (含停權機制與角色打包)
// ========================================
export const login = async (req, res) => {
    console.log("收到的登入 req.body:", req.body);
    try {
        // 欄位對齊：配合前端發送的 { email, password }，解構出對應的 key
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ success: false, message: "Email and password are required" });
        }

        // 異步寫法：改用 await 撈取資料庫
        const sql = "SELECT * FROM user WHERE email = ?";
        const [results] = await db.query(sql, [email]);

        if (results.length > 0) {
            const user = results[0];

            // 🌟 1. 檢查信用分數 (停權機制 - 保留我們的新邏輯)
            if (user.credit_score !== null && user.credit_score < 60) {
                return res.status(403).json({ 
                    success: false, 
                    message: "Account suspended. Your credit score has fallen below the minimum requirement (60)." 
                });
            }

            // 🌟 2. 驗證密碼 (結合隊友的註解)
            const match = await bcrypt.compare(password, user.password);
            if (!match) {
                return res.status(401).json({ success: false, message: "Invalid email or password" });
            }

            // 🌟 3. 簽發認證 Token (將 user_id 與 role 打包)
            const token = jwt.sign(
                { _id: user.user_id || user.id, role: user.role }, 
                process.env.PASSPORT_SECRET || "your_fallback_secret", 
                { expiresIn: "1h" } 
            );

            delete user.password;

            console.log("登入成功，發送 Token 中... 角色為:", user.role);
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