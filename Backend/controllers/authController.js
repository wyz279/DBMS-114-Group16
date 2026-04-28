import db from "../lib/mysql.js";

// 註冊
export const signup = (req, res) => {
  const { fullName, nickname, campusEmail, password } = req.body;

  const sql = "INSERT INTO users (fullName, nickname, campusEmail, password) VALUES (?, ?, ?, ?)";
  db.query(sql, [fullName, nickname, campusEmail, password], (err, result) => {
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

  const sql = "SELECT * FROM users WHERE campusEmail = ? AND password = ?";
  db.query(sql, [campusEmail, password], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ success: false, message: "Database error" });
    }
    if (results.length > 0) {
      res.json({ success: true, message: "Login successful" });
    } else {
      res.status(401).json({ success: false, message: "Invalid email or password" });
    }
  });
};
