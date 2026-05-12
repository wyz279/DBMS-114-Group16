import db from "../lib/mysql.js";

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
        
        try {
            const [report] = await db.query('SELECT * FROM report WHERE report_id = ?', [report_id]);
            if (report.length === 0) return res.status(404).json({ message: "找不到該檢舉案" });

            const { reported_user_id, reason } = report[0];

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
                
                // 注意：這裡的 status 設為 'approve'
                // 如果資料庫報錯，請先執行：ALTER TABLE report MODIFY COLUMN status enum('pending','investigating','approve','cancel');
                await db.query("UPDATE report SET status = 'approve' WHERE report_id = ?", [report_id]);
                await db.query('UPDATE user SET credit_score = credit_score - ? WHERE user_id = ?', [penaltyPoints, reported_user_id]);
                
                res.json({ message: `檢舉成立，已扣除該用戶 ${penaltyPoints} 分` });
            } else if (action === 'cancel') {
                // 這裡的 status 設為 'cancel'
                await db.query("UPDATE report SET status = 'cancel' WHERE report_id = ?", [report_id]);
                res.json({ message: "檢舉已取消/不成立" });
            }
        } catch (error) {
            console.error("審核過程失敗:", error);
            res.status(500).json({ message: "審核失敗", error });
        }
    }
};

export default adminController;