import mysqlConnectionPool from "../lib/mysql.js";

// 建立聊天室
export const createChatroom = async (req, res) => {
    const { seller_id, buyer_id } = req.body;
    try {
        const [result] = await mysqlConnectionPool.query(
            "INSERT INTO chatroom (seller_id, buyer_id) VALUES (?, ?)",
            [seller_id, buyer_id]
        );
        res.json({ success: true, chatroom_id: result.insertId });
    } catch (err) {
        res.status(500).json({ success: false, message: "DB error", error: err.message });
    }
};

// 查詢使用者的聊天室列表
export const getChatrooms = async (req, res) => {
    const { userId } = req.params;
    try {
        const [results] = await mysqlConnectionPool.query(
            `SELECT c.chatroom_id, c.seller_id, c.buyer_id,
                    u_s.nickname AS seller_nickname,
                    u_b.nickname AS buyer_nickname
             FROM chatroom c
             LEFT JOIN user u_s ON c.seller_id = u_s.user_id
             LEFT JOIN user u_b ON c.buyer_id  = u_b.user_id
             WHERE c.seller_id = ? OR c.buyer_id = ?
             ORDER BY c.chatroom_id DESC`,
            [userId, userId]
        );
        res.json(results);
    } catch (err) {
        res.status(500).json({ success: false, message: "DB error", error: err.message });
    }
};

// 查詢聊天室的訊息紀錄
export const getMessages = async (req, res) => {
    const { chatroomId } = req.params;
    try {
        const [results] = await mysqlConnectionPool.query(
            "SELECT * FROM message WHERE chatroom_id = ? ORDER BY sent_time ASC",
            [chatroomId]
        );
        res.json(results);
    } catch (err) {
        res.status(500).json({ success: false, message: "DB error", error: err.message });
    }
};

// 找到既有聊天室或新建（從商品頁發起時使用）
export const findOrCreateChatroom = async (req, res) => {
    const { seller_id, buyer_id, item_id, item_type, item_title, item_price } = req.body;
    try {
        const [existing] = await mysqlConnectionPool.query(
            "SELECT * FROM chatroom WHERE (seller_id = ? AND buyer_id = ?) OR (seller_id = ? AND buyer_id = ?) LIMIT 1",
            [seller_id, buyer_id, buyer_id, seller_id]   
        );

        let chatroomId;
        let isNew = false;

        if (existing.length > 0) {
            chatroomId = existing[0].chatroom_id;
        } else {
            const [result] = await mysqlConnectionPool.query(
                "INSERT INTO chatroom (seller_id, buyer_id) VALUES (?, ?)",
                [seller_id, buyer_id]
            );
            chatroomId = result.insertId;
            isNew = true;
        }

        if (item_title) {
            const [lastCtx] = await mysqlConnectionPool.query(
                `SELECT message_content FROM message
                WHERE chatroom_id = ? AND message_type = 'item_context'
                ORDER BY message_id DESC LIMIT 1`,
                [chatroomId]
            );

            let shouldInsert = true;
            if (lastCtx.length > 0) {
                try {
                    const lastData = JSON.parse(lastCtx[0].message_content);
                    if (String(lastData.item_id) === String(item_id)) {
                        shouldInsert = false; 
                    }
                } catch { /* parse 失敗則仍插入 */ }
            }

            if (shouldInsert) {
                const contextContent = JSON.stringify({ item_id, item_type, item_title, item_price: item_price || '' });
                await mysqlConnectionPool.query(
                    "INSERT INTO message (chatroom_id, sender_id, message_content, message_type) VALUES (?, ?, ?, ?)",
                    [chatroomId, buyer_id, contextContent, 'item_context']
                );
            }
        }

        res.json({ success: true, chatroom_id: chatroomId, is_new: isNew });
    } catch (err) {
        console.error("findOrCreateChatroom error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    }
};

// Reserve 申請：建立聊天室（若無）+ 插入 reserve_request 訊息 + 發全局通知
export const sendReserveRequest = async (req, res) => {
    const { seller_id, buyer_id, buyer_name, item_id, item_type, item_title } = req.body;
    try {
        const [existing] = await mysqlConnectionPool.query(
            `SELECT * FROM chatroom
             WHERE (seller_id = ? AND buyer_id = ?) OR (seller_id = ? AND buyer_id = ?)
             LIMIT 1`,
            [seller_id, buyer_id, buyer_id, seller_id]
        );

        let chatroomId;
        if (existing.length > 0) {
            chatroomId = existing[0].chatroom_id;
        } else {
            const [result] = await mysqlConnectionPool.query(
                "INSERT INTO chatroom (seller_id, buyer_id) VALUES (?, ?)",
                [seller_id, buyer_id]
            );
            chatroomId = result.insertId;
        }

        const content = JSON.stringify({
            item_id, item_type, item_title,
            buyer_id, buyer_name,
            status: 'pending'
        });
        const [msgResult] = await mysqlConnectionPool.query(
            "INSERT INTO message (chatroom_id, sender_id, message_content, message_type) VALUES (?, ?, ?, ?)",
            [chatroomId, buyer_id, content, 'reserve_request']
        );

        await mysqlConnectionPool.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_request', 'New Reserve Request', ?, FALSE, ?, ?)`,
            [
                seller_id,
                `${buyer_name} wants to reserve your item "${item_title}". Check your Chat Hub to respond.`,
                item_type,
                item_id
            ]
        );

        res.json({ success: true, chatroom_id: chatroomId, message_id: msgResult.insertId });
    } catch (err) {
        console.error("sendReserveRequest error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    }
};

// Reserve 回應：accept / decline / withdraw
export const respondReserve = async (req, res) => {
    const { message_id, action } = req.body;
    try {
        const [msgs] = await mysqlConnectionPool.query(
            "SELECT * FROM message WHERE message_id = ? AND message_type = 'reserve_request'",
            [message_id]
        );
        if (msgs.length === 0)
            return res.status(404).json({ success: false, error: "Request not found" });

        const data = JSON.parse(msgs[0].message_content);
        const newStatus = action === 'accept'  ? 'accepted'
                        : action === 'decline' ? 'declined'
                        :                        'withdrawn';

        await mysqlConnectionPool.query(
            "UPDATE message SET message_content = ? WHERE message_id = ?",
            [JSON.stringify({ ...data, status: newStatus }), message_id]
        );

                if (action === 'accept') {
            const tableMap = { sale: 'sale_item', rent: 'rent_item' };
            const table = tableMap[data.item_type];
            if (table) {
                await mysqlConnectionPool.query(
                    `UPDATE ${table} SET status = 'Reserved' WHERE item_id = ?`,
                    [data.item_id]
                );
            }
            await mysqlConnectionPool.query(
                `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
                 VALUES (?, 'trade_request', 'Reserve Request Accepted', ?, FALSE, ?, ?)`,
                [
                    data.buyer_id,
                    `Your reserve request for "${data.item_title}" has been accepted! Meet up on campus to complete the transaction.`,
                    data.item_type,
                    data.item_id
                ]
            );
        } else if (action === 'decline') {
            await mysqlConnectionPool.query(
                `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
                 VALUES (?, 'trade_request', 'Reserve Request Declined', ?, FALSE, ?, ?)`,
                [
                    data.buyer_id,
                    `Your reserve request for "${data.item_title}" was declined.`,
                    data.item_type,
                    data.item_id
                ]
            );
        } else if (action === 'withdraw') {
            const [chatroom] = await mysqlConnectionPool.query(
                "SELECT seller_id FROM chatroom WHERE chatroom_id = ?",
                [msgs[0].chatroom_id]
            );
            await mysqlConnectionPool.query(
                `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
                 VALUES (?, 'trade_request', 'Reserve Request Withdrawn', ?, FALSE, ?, ?)`,
                [
                    chatroom[0].seller_id,
                    `The reserve request for "${data.item_title}" was withdrawn by the buyer.`,
                    data.item_type,
                    data.item_id
                ]
            );
        }

        res.json({ success: true });
    } catch (err) {
        console.error("respondReserve error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    }
};

// 取消交易：任一方皆可，update status → transaction_cancelled，通知另一方
export const cancelTransaction = async (req, res) => {
    const { message_id, cancelled_by_id, cancelled_by_name } = req.body;
    try {
        const [msgs] = await mysqlConnectionPool.query(
            "SELECT * FROM message WHERE message_id = ? AND message_type = 'reserve_request'",
            [message_id]
        );
        if (msgs.length === 0)
            return res.status(404).json({ success: false, error: "Request not found" });

        const data = JSON.parse(msgs[0].message_content);
        if (data.status !== 'accepted')
            return res.status(400).json({ success: false, error: "Transaction is not in accepted state" });

        await mysqlConnectionPool.query(
            "UPDATE message SET message_content = ? WHERE message_id = ?",
            [JSON.stringify({ ...data, status: 'transaction_cancelled', cancelled_by_id, cancelled_by_name }), message_id]
        );

        const [chatroom] = await mysqlConnectionPool.query(
            "SELECT seller_id FROM chatroom WHERE chatroom_id = ?",
            [msgs[0].chatroom_id]
        );
        const otherUserId = String(cancelled_by_id) === String(data.buyer_id)
            ? chatroom[0].seller_id
            : data.buyer_id;

        await mysqlConnectionPool.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_request', 'Transaction Cancelled', ?, FALSE, ?, ?)`,
            [
                otherUserId,
                `The transaction for "${data.item_title}" was cancelled by ${cancelled_by_name}.`,
                data.item_type,
                data.item_id
            ]
        );

        res.json({ success: true });
    } catch (err) {
        console.error("cancelTransaction error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    }
};

// 完成交易：只有買家可按，update status → transaction_completed，寫入 transactions，通知雙方
export const completeTransaction = async (req, res) => {
    const { message_id, buyer_id } = req.body;
    try {
        const [msgs] = await mysqlConnectionPool.query(
            "SELECT * FROM message WHERE message_id = ? AND message_type = 'reserve_request'",
            [message_id]
        );
        if (msgs.length === 0)
            return res.status(404).json({ success: false, error: "Request not found" });

        const data = JSON.parse(msgs[0].message_content);
        if (data.status !== 'accepted')
            return res.status(400).json({ success: false, error: "Transaction is not in accepted state" });
        if (String(data.buyer_id) !== String(buyer_id))
            return res.status(403).json({ success: false, error: "Only the buyer can mark as complete" });

        const [chatroom] = await mysqlConnectionPool.query(
            "SELECT seller_id FROM chatroom WHERE chatroom_id = ?",
            [msgs[0].chatroom_id]
        );
        const seller_id = chatroom[0].seller_id;

        await mysqlConnectionPool.query(
            "UPDATE message SET message_content = ? WHERE message_id = ?",
            [JSON.stringify({ ...data, status: 'transaction_completed' }), message_id]
        );

        // Map item_type and fetch price from DB
        let txItemType  = 'sell';
        let finalPrice  = 0;
        let depositPaid = 0;

        if (data.item_type === 'rent') {
            txItemType = 'rent';
            const [rentRows] = await mysqlConnectionPool.query(
                "SELECT daily_rent, deposit FROM rent_item WHERE item_id = ?",
                [data.item_id]
            );
            if (rentRows.length > 0) {
                finalPrice  = rentRows[0].daily_rent || 0;
                depositPaid = rentRows[0].deposit    || 0;
            }
        } else if (data.item_type === 'sale') {
            const [saleRows] = await mysqlConnectionPool.query(
                "SELECT price FROM sale_item WHERE item_id = ?",
                [data.item_id]
            );
            if (saleRows.length > 0) {
                finalPrice = saleRows[0].price || 0;
                txItemType = finalPrice > 0 ? 'sell' : 'giveaway';
            }
        }

        await mysqlConnectionPool.query(
            `INSERT INTO transactions (item_id, item_type, buyer_id, seller_id, final_price, deposit_paid, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 'completed', NOW())`,
            [data.item_id, txItemType, data.buyer_id, seller_id, finalPrice, depositPaid]
        );

        const reviewMsg = `Transaction for "${data.item_title}" is complete! Don't forget to leave a review.`;
        await mysqlConnectionPool.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_complete', 'Transaction Complete!', ?, FALSE, ?, ?),
                    (?, 'trade_complete', 'Transaction Complete!', ?, FALSE, ?, ?)`,
            [
                data.buyer_id, reviewMsg, data.item_type, data.item_id,
                seller_id,     reviewMsg, data.item_type, data.item_id
            ]
        );

        res.json({ success: true });
    } catch (err) {
        console.error("completeTransaction error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    }
};