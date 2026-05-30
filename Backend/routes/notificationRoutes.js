// routes/notificationRoutes.js
import express from "express";
import pool from "../lib/mysql.js";
import passport from "passport";

const router = express.Router();

// [GET] 取得特定使用者的所有通知 (最新的在最上面！)
router.get("/:user_id", passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const userId = req.params.user_id;
    const sql = `SELECT * FROM notification WHERE user_id = ? ORDER BY created_at DESC`;
    const [rows] = await pool.execute(sql, [userId]);

    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [PUT] 將單筆通知標記為「已讀」
router.put("/:notification_id/read", passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const notificationId = req.params.notification_id;
    const sql = `UPDATE notification SET is_read = TRUE WHERE notification_id = ?`;
    const [result] = await pool.execute(sql, [notificationId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }

    res.json({ success: true, message: "Notification marked as read" });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [PUT] 一鍵全讀！將特定使用者的「所有未讀通知」標記為已讀
router.put("/user/:user_id/read-all", passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const userId = req.params.user_id;
    const sql = `UPDATE notification SET is_read = TRUE WHERE user_id = ? AND is_read = FALSE`;
    await pool.execute(sql, [userId]);

    res.json({ success: true, message: "All notifications marked as read" });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// [POST] 測試用：手動新增一筆通知
router.post("/test-create", passport.authenticate("jwt", { session: false }), async (req, res) => {
  try {
    const { user_id, type, title, content, source_type, source_id } = req.body;
    const sql = `
      INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id) 
      VALUES (?, ?, ?, ?, FALSE, ?, ?)
    `;
    await pool.execute(sql, [user_id, type, title, content, source_type, source_id]);

    res.json({ success: true, message: "Test notification created successfully" });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
