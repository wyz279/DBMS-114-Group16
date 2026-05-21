// controllers/adminController.js
import db from "../lib/mysql.js";
import notificationController from "./notificationController.js"; // 引入通知控制

const adminController = {
    getAllReports: async (req, res) => {
        try {
            const [reports] = await db.query(`
                SELECT * FROM report 
                ORDER BY reported_time DESC
            `);
            res.json(reports);
        } catch (error) {
            console.error("獲取檢舉資料失敗:", error);
            res.status(500).json({ message: "伺服器錯誤", error });
        }
    },

    reviewReport: async (req, res) => {
        const { report_id, action } = req.body; // action 為 'approve' 或 'cancel'
        
        // 取得連線以啟用 Transaction 交易機制
        const connection = await db.getConnection();
        
        try {
            await connection.beginTransaction();

            // 1. 檢查有無該筆檢舉案
            const [report] = await connection.query('SELECT * FROM report WHERE report_id = ?', [report_id]);
            if (report.length === 0) {
                connection.release();
                return res.status(404).json({ message: "找不到該檢舉案" });
            }

            const { reporter_id, reported_user_id, reason } = report[0];

            const penaltyMap = {
                'Prohibited Items': 10, 'Counterfeits & Infringement': 15,
                'Misleading Descriptions': 10, 'Keyword Spamming': 10,
                'Directing Offline Transactions': 15, 'Malicious Non-payment/Non-pickup': 20,
                'Duplicate Listings': 10, 'Inaccurate Pricing': 20,
                'Verbal Abuse': 20, 'Spammin': 15, 'Retaliatory Ratings': 15,
                'Phishing Links': 25, 'Suspicious Accounts': 15
            };

            if (action === 'approve') {
                const penaltyPoints = penaltyMap[reason] || 0;
                
                // A. 更新檢舉狀態為 'approve'
                await connection.query("UPDATE report SET status = 'approve' WHERE report_id = ?", [report_id]);
                
                // B. 扣除被檢舉者分數
                await connection.query('UPDATE user SET credit_score = credit_score - ? WHERE user_id = ?', [penaltyPoints, reported_user_id]);
                
                // C. 發送通知給檢舉人
                await notificationController.createNotification({
                    user_id: reporter_id,
                    type: 'report_approved',
                    title: '檢舉結果通知',
                    content: `您先前提出的違規檢舉已審核通過。感謝您共同維護校園二手交易平台的環境。`,
                    source_type: 'report',
                    source_id: report_id
                });

                // D. 發送通知給被檢舉者
                await notificationController.createNotification({
                    user_id: reported_user_id,
                    type: 'report_approved',
                    title: '違規處分通知',
                    content: `經系統管理員人工審核，確認您因「${reason}」違反平台守則，已扣除信用評分 ${penaltyPoints} 分。`,
                    source_type: 'report',
                    source_id: report_id
                });
                
                await connection.commit();
                res.json({ message: `檢舉成立，已扣除該用戶 ${penaltyPoints} 分，並已通知雙方` });

            } else if (action === 'cancel') {
                // A. 更新檢舉狀態為 'cancel'
                await connection.query("UPDATE report SET status = 'cancel' WHERE report_id = ?", [report_id]);
                
                // B. 只發送通知給檢舉人 (被檢舉者不收到任何通知，不告知原因)
                await notificationController.createNotification({
                    user_id: reporter_id,
                    type: 'report_canceled',
                    title: '檢舉結果通知',
                    content: `您先前提出的違規檢舉經人工審核，結果為不成立。`,
                    source_type: 'report',
                    source_id: report_id
                });

                await connection.commit();
                res.json({ message: "檢舉不成立，已通知檢舉者" });
            } else {
                throw new Error("不合法的審核動作 (Action)");
            }

        } catch (error) {
            await connection.rollback();
            console.error("審核過程失敗，資料已回滾:", error);
            res.status(500).json({ message: "審核失敗", error: error.message });
        } finally {
            connection.release(); // 釋放連線回 Pool
        }
    }
};

export default adminController;