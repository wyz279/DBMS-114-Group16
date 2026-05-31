// controllers/notificationController.js
import db from "../lib/mysql.js";

const notificationController = {
    // 供其他外部 Controller 呼叫的共用函數
    createNotification: async (
        { user_id, type, title, content, source_type, source_id },
        connection = db
    ) => {

        const sql = `
            INSERT INTO notification (
                user_id,
                type,
                title,
                content,
                is_read,
                source_type,
                source_id
            ) 
            VALUES (?, ?, ?, ?, FALSE, ?, ?)
        `;

        const [result] = await connection.execute(sql, [
            user_id,
            type,
            title,
            content,
            source_type,
            source_id
        ]);

        return result;
    },

    // [GET] 取得特定使用者的所有通知
    getNotificationsByUser: async (req, res) => {
        try {
            const userId = req.params.user_id;
            const sql = `SELECT * FROM notification WHERE user_id = ? ORDER BY created_at DESC`;
            const [rows] = await db.execute(sql, [userId]);
            res.json({ success: true, data: rows });
        } catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // [PUT] 將單筆通知標記為「已讀」
    markAsRead: async (req, res) => {
        try {
            const notificationId = req.params.notification_id;
            const sql = `UPDATE notification SET is_read = TRUE WHERE notification_id = ?`;
            const [result] = await db.execute(sql, [notificationId]);

            if (result.affectedRows === 0) {
                return res.status(404).json({ success: false, message: "Notification not found" }); 
            }
            res.json({ success: true, message: "Notification marked as read" });
        } catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    // [PUT] 一鍵全讀
    markAllAsRead: async (req, res) => {
        try {
            const userId = req.params.user_id;
            const sql = `UPDATE notification SET is_read = TRUE WHERE user_id = ? AND is_read = FALSE`;
            await db.execute(sql, [userId]);
            res.json({ success: true, message: "All notifications marked as read" }); 
        } catch (error) {
            res.status(500).json({ success: false, error: error.message });
        }
    }
};

export default notificationController;