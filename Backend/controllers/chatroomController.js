import db from "../lib/mysql.js";

// 建立聊天室
export const createChatroom = (req, res) => {
  const { seller_id, buyer_id } = req.body;
  const sql = "INSERT INTO chatroom (seller_id, buyer_id) VALUES (?, ?)";
  db.query(sql, [seller_id, buyer_id], (err, result) => {
     // 錯誤
    if (err) return res.status(500).json({ success: false, message: "DB error" });
    // 成功建立聊天室 回傳chatroom_id
    res.json({ success: true, chatroom_id: result.insertId });
  });
};

// 查詢使用者的聊天室列表
export const getChatrooms = (req, res) => {
  const { userId } = req.params;
  const sql = "SELECT * FROM chatroom WHERE seller_id = ? OR buyer_id = ?";
  db.query(sql, [userId, userId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "DB error" });
    res.json(results);
  });
};

// 查詢單一聊天室的訊息紀錄
export const getMessages = (req, res) => {
  const { chatroomId } = req.params;
  const sql = "SELECT * FROM message WHERE chatroom_id = ? ORDER BY sent_time ASC";
  db.query(sql, [chatroomId], (err, results) => {
    if (err) return res.status(500).json({ success: false, message: "DB error" });
    res.json(results);
  });
};