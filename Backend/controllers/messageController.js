import mysqlConnectionPool from "../lib/mysql.js";

export const sendMessage = async (req, res) => {
    const { chatroom_id, sender_id, message_content, message_type } = req.body;
    try {
        const [result] = await mysqlConnectionPool.query(
            "INSERT INTO message (chatroom_id, sender_id, message_content, message_type) VALUES (?, ?, ?, ?)",
            [chatroom_id, sender_id, message_content, message_type || 'text']
        );
        res.json({ success: true, message_id: result.insertId });
    } catch (err) {
        res.status(500).json({ success: false, message: "DB error", error: err.message });
    }
};

export const getMessages = async (req, res) => {
    const { chatroomId } = req.params;
    const { userId } = req.query;
    try {
        const [results] = await mysqlConnectionPool.query(
            "SELECT * FROM message WHERE chatroom_id = ? ORDER BY sent_time ASC",
            [chatroomId]
        );
        if (userId) {
            await mysqlConnectionPool.query(
                "UPDATE message SET is_read = TRUE WHERE chatroom_id = ? AND sender_id != ?",
                [chatroomId, userId]
            );
        }
        res.json({ success: true, data: results });
    } catch (err) {
        res.status(500).json({ success: false, message: "DB error", error: err.message });
    }
};

export const getUnreadCount = async (req, res) => {
    const { userId } = req.params;
    try {
        const [results] = await mysqlConnectionPool.query(
            `SELECT m.chatroom_id, COUNT(*) AS unread_count
             FROM message m
             JOIN chatroom c ON m.chatroom_id = c.chatroom_id
             WHERE m.is_read = FALSE
               AND m.sender_id != ?
               AND (c.seller_id = ? OR c.buyer_id = ?)
             GROUP BY m.chatroom_id`,
            [userId, userId, userId]
        );
        res.json({ success: true, data: results });
    } catch (err) {
        res.status(500).json({ success: false, message: "DB error", error: err.message });
    }
};

export const uploadImage = (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: "No file uploaded" });
    const imageUrl = `http://localhost:3000/uploads/${req.file.filename}`;
    res.json({ success: true, url: imageUrl });
};