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

//查詢訊息
export const getMessages = (req, res) => {
  const { chatroomId } = req.params;
  const { userId } = req.query; // 前端傳目前使用者 ID
  const sql = "SELECT * FROM message WHERE chatroom_id = ?";
  db.query(sql, [chatroomId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "資料庫錯誤" });
    // 更新已讀狀態
    const updateSql = "UPDATE message SET is_read = TRUE WHERE chatroom_id = ? AND sender_id != ?";
    db.query(updateSql, [chatroomId, userId]);

    res.json({ success: true, data: results });
  });
};

//未讀訊息數
export const getUnreadCount = (req, res) => {
  const { userId } = req.params;
  const sql = `
    SELECT chatroom_id, COUNT(*) AS unread_count
    FROM message
    WHERE is_read = FALSE AND sender_id != ?
    GROUP BY chatroom_id
  `;
  db.query(sql, [userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "資料庫錯誤" });
    res.json({ success: true, data: results });
  });
};