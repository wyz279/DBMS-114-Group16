import db from "../lib/mysql.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

// 註冊
export const signup = async (req, res) => {
  try {
    console.log("收到的 req.body:", req.body);
    const { username, nickname, campusEmail, password } = req.body;
    const userEmail = campusEmail;

    // 加密密碼
    const hashedPassword = await bcrypt.hash(password, 10);

    const sql = "INSERT INTO user (username, nickname, email, password, role) VALUES (?, ?, ?, ?, ?)";
    db.query(sql, [username, nickname, userEmail, hashedPassword, "user"], (err, result) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ success: false, message: "Database error" });
      }
      res.json({ success: true, message: "User registered successfully" });
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// 登入
export const login = async (req, res) => {
  const { campusEmail, password } = req.body;
  const userEmail = campusEmail;

  const sql = "SELECT * FROM user WHERE email = ?";
  db.query(sql, [userEmail], async (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    if (results.length > 0) {
      const user = results[0];

      // 比對密碼
      const match = await bcrypt.compare(password, user.password);
      if (!match) {
        return res.status(401).json({ success: false, message: "Invalid email or password" });
      }

      // 簽發 JWT，把 user_id 打包進 payload，欄位名要對應 passport.js 用的 jwt_payload._id
      const token = jwt.sign(
        { _id: user.user_id, role: user.role }, // payload
        process.env.PASSPORT_SECRET,            // 密鑰要和 passport.js 一樣
        { expiresIn: "1h" }                     // token 有效期
      );

      // 不要回傳密碼
      delete user.password;

      res.json({ success: true, message: "Login successful", token, user });
    } else {
      res.status(401).json({ success: false, message: "Invalid email or password" });
    }
  });
};

