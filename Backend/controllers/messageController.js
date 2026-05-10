import db from "../lib/mysql.js";

// 傳送訊息
export const sendMessage = (req, res) => {
  const { chatroom_id, sender_id, message_content, message_type } = req.body;

  const sql = "INSERT INTO message (chatroom_id, sender_id, message_content, message_type) VALUES (?, ?, ?, ?)";
  db.query(sql, [chatroom_id, sender_id, message_content, message_type], (err, result) => {
    if (err) {
      // 資料庫錯誤
      return res.status(500).json({ success: false, message: "資料庫錯誤" });
    }
    // 成功傳送訊息，回傳message_id
    res.json({ success: true, message_id: result.insertId });
  });
};
