// controllers/adminController.js
import db from "../lib/mysql.js";
import notificationController from "./notificationController.js"; // 引入通知控制

const adminController = {
    getAllReports: async (req, res) => {
        try {
            // A. 撈取所有原始檢舉案
            const [reports] = await db.query(`
                SELECT * FROM report 
                ORDER BY reported_time DESC
            `);

            // B. 計算已處理案件數 (status 為 approve 或 cancel)
            const [resolvedCountResult] = await db.query(`
                SELECT COUNT(*) AS resolvedCount FROM report WHERE status IN ('approve', 'cancel')
            `);
            const resolvedDisputes = resolvedCountResult[0].resolvedCount;

            // C. 計算全平台使用者的平均信用分數 (System Integrity)
            const [avgScoreResult] = await db.query(`
                SELECT AVG(credit_score) AS avgScore FROM user
            `);
            // 改為保留原始數值，不做四捨五入取整
            const systemIntegrity = avgScoreResult[0].avgScore ? Number(avgScoreResult[0].avgScore) : 100;

            // 包裝成一個物件包裹回傳給前端
            res.json({
                reports,
                resolvedDisputes,
                systemIntegrity
            });

        } catch (error) {
            console.error("Failed to retrieve report data.", error);
            res.status(500).json({ message: "Server error.", error });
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
                return res.status(404).json({ message: "Report not found." });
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
                    title: 'Notification of Report Result',
                    content: `Your recent report has been reviewed and approved. Thank you for helping us maintain a safe environment for the campus second-hand marketplace.`,
                    source_type: 'report',
                    source_id: report_id
                }, connection);

                // D. 發送通知給被檢舉者
                await notificationController.createNotification({
                    user_id: reported_user_id,
                    type: 'report_approved',
                    title: 'Notice of Violation Penalty',
                    content: `Following a manual review by the administrator, it has been confirmed that you violated platform guidelines due to ${reason}.Credit points have been deducted from your account. (${penaltyPoints} points).`,
                    source_type: 'report',
                    source_id: report_id
                }, connection);
                
                await connection.commit();
                res.json({ message: `Report upheld. ${penaltyPoints} credit points have been deducted from the user, and both parties have been notified.` });

            } else if (action === 'cancel') {
                // A. 更新檢舉狀態為 'cancel'
                await connection.query("UPDATE report SET status = 'cancel' WHERE report_id = ?", [report_id]);
                
                // B. 只發送通知給檢舉人 (被檢舉者不收到任何通知，不告知原因)
                await notificationController.createNotification({
                    user_id: reporter_id,
                    type: 'report_canceled',
                    title: 'Notification of Report Result',
                    content: `Following a manual review, your recent report has been dismissed (result: not upheld).`,
                    source_type: 'report',
                    source_id: report_id
                }, connection);

                await connection.commit();
                res.json({ message: "Report not upheld; the reporter has been notified." });
            } else {
                throw new Error("Invalid review action.");
            }
            //await connection.commit(); // 成功就解鎖

        } catch (error) {
            await connection.rollback();
            console.error("Review process failed. Data has been rolled back.:", error);
            res.status(500).json({ message: "Review failed.", error: error.message });
        } finally {
            connection.release(); // 釋放連線回 Pool
        }
    }
};

export default adminController;