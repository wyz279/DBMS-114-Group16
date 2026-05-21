import db from "../lib/mysql.js";
import jwt from "jsonwebtoken";

// 註冊
export const signup = (req, res) => {
  console.log("收到的 req.body:", req.body);

  const { username, nickname, campusEmail, password } = req.body;

  const sql = "INSERT INTO user (username, nickname, campusEmail, password) VALUES (?, ?, ?, ?)";
  db.query(sql, [username, nickname, campusEmail, password], (err, result) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    res.json({ success: true, message: "User registered successfully" });
  });
};

// 登入
export const login = (req, res) => {
  const { campusEmail, password } = req.body;

  const sql = "SELECT * FROM user WHERE campusEmail = ? AND password = ?";
  db.query(sql, [campusEmail, password], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    if (results.length > 0) {
      const user = results[0];

      // 簽發 JWT，把 user_id 打包進 payload，欄位名要對應 passport.js 用的 jwt_payload._id
      const token = jwt.sign(
        { _id: user.user_id, role: user.role }, // payload
        process.env.PASSPORT_SECRET,            // 密鑰要和 passport.js 一樣
        { expiresIn: "1h" }                     // token 有效期
      );

      res.json({ success: true, message: "Login successful", token });
    } else {
      res.status(401).json({ success: false, message: "Invalid email or password" });
    }
  });
};

