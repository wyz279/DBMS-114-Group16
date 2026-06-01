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
                    u_s.nickname  AS seller_nickname,
                    u_b.nickname  AS buyer_nickname,
                    u_s.avatar_url AS seller_avatar,
                    u_b.avatar_url AS buyer_avatar,
                    (SELECT MAX(sent_time) FROM message WHERE chatroom_id = c.chatroom_id) AS last_message_time
             FROM chatroom c
             LEFT JOIN user u_s ON c.seller_id = u_s.user_id
             LEFT JOIN user u_b ON c.buyer_id  = u_b.user_id
             WHERE c.seller_id = ? OR c.buyer_id = ?
             ORDER BY last_message_time DESC`,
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

export const sendReserveRequest = async (req, res) => {
    const { seller_id, buyer_id, buyer_name, item_id, item_type, item_title } = req.body;
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();

        // Lock the item row to prevent concurrent reserve requests
        const tableMap = {
            sale: 'sale_item', rent: 'rent_item',
            wanted: 'wanted_item', wanted_rent: 'wanted_rent_item'
        };
        const table = tableMap[item_type];
        if (table) {
            const [itemRows] = await connection.query(
                `SELECT status FROM ${table} WHERE item_id = ? FOR UPDATE`, [item_id]
            );
            if (itemRows.length === 0) {
                await connection.rollback();
                return res.status(404).json({ success: false, error: "Item not found" });
            }
            if (itemRows[0].status !== 'Open') {
                await connection.rollback();
                return res.status(409).json({ success: false, error: "Item is no longer available" });
            }
        }

        const [existing] = await connection.query(
            `SELECT * FROM chatroom
             WHERE (seller_id = ? AND buyer_id = ?) OR (seller_id = ? AND buyer_id = ?)
             LIMIT 1`,
            [seller_id, buyer_id, buyer_id, seller_id]
        );

        let chatroomId;
        if (existing.length > 0) {
            chatroomId = existing[0].chatroom_id;
        } else {
            const [result] = await connection.query(
                "INSERT INTO chatroom (seller_id, buyer_id) VALUES (?, ?)",
                [seller_id, buyer_id]
            );
            chatroomId = result.insertId;
        }

        let txItemType  = 'sell';
        let finalPrice  = 0;
        let depositPaid = 0;

        if (item_type === 'rent') {
            txItemType = 'rent';
            const [rentRows] = await connection.query(
                "SELECT daily_rent, deposit FROM rent_item WHERE item_id = ?", [item_id]
            );
            if (rentRows.length > 0) {
                finalPrice  = rentRows[0].daily_rent || 0;
                depositPaid = rentRows[0].deposit    || 0;
            }
        } else if (item_type === 'sale') {
            const [saleRows] = await connection.query(
                "SELECT price FROM sale_item WHERE item_id = ?", [item_id]
            );
            if (saleRows.length > 0) {
                finalPrice = saleRows[0].price || 0;
                txItemType = finalPrice > 0 ? 'sell' : 'giveaway';
            }
        }

        const [txResult] = await connection.query(
            `INSERT INTO transactions (item_id, item_type, transaction_type, buyer_id, seller_id, final_price, deposit_paid, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NOW())`,
            [item_id, item_type, txItemType, buyer_id, seller_id, finalPrice, depositPaid]
        );
        const transaction_id = txResult.insertId;

        const content = JSON.stringify({
            item_id, item_type, item_title,
            buyer_id, buyer_name,
            status: 'pending',
            transaction_id
        });
        const [msgResult] = await connection.query(
            "INSERT INTO message (chatroom_id, sender_id, message_content, message_type) VALUES (?, ?, ?, ?)",
            [chatroomId, buyer_id, content, 'reserve_request']
        );

        await connection.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_request', 'New Reserve Request', ?, FALSE, ?, ?)`,
            [
                seller_id,
                `${buyer_name} wants to reserve your item "${item_title}". Check your Chat Hub to respond.`,
                'chatroom', chatroomId
            ]
        );

        await connection.commit();
        res.json({ success: true, chatroom_id: chatroomId, message_id: msgResult.insertId });
    } catch (err) {
        await connection.rollback();
        console.error("sendReserveRequest error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        connection.release();
    }
};

// ISO 回應：responder 點「I can sell/rent」
export const sendISOResponse = async (req, res) => {
    const { iso_poster_id, responder_id, responder_name, item_id, item_type, item_title } = req.body;
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();

        // Lock the ISO item row to prevent concurrent responses
        const isoTable = item_type === 'wanted_rent' ? 'wanted_rent_item' : 'wanted_item';
        const [itemRows] = await connection.query(
            `SELECT status FROM ${isoTable} WHERE item_id = ? FOR UPDATE`, [item_id]
        );
        if (itemRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, error: "Item not found" });
        }
        if (itemRows[0].status !== 'Open') {
            await connection.rollback();
            return res.status(409).json({ success: false, error: "Item is no longer available" });
        }

        const [existing] = await connection.query(
            `SELECT * FROM chatroom
             WHERE (seller_id = ? AND buyer_id = ?) OR (seller_id = ? AND buyer_id = ?)
             LIMIT 1`,
            [iso_poster_id, responder_id, responder_id, iso_poster_id]
        );

        let chatroomId;
        if (existing.length > 0) {
            chatroomId = existing[0].chatroom_id;
        } else {
            const [result] = await connection.query(
                "INSERT INTO chatroom (seller_id, buyer_id) VALUES (?, ?)",
                [iso_poster_id, responder_id]
            );
            chatroomId = result.insertId;
        }

        const txItemType = item_type === 'wanted_rent' ? 'rent' : 'request';
        const [txResult] = await connection.query(
            `INSERT INTO transactions (item_id, item_type, transaction_type, buyer_id, seller_id, final_price, deposit_paid, status, created_at)
             VALUES (?, ?, ?, ?, ?, 0, 0, 'pending', NOW())`,
            [item_id, item_type, txItemType, iso_poster_id, responder_id]
        );
        const transaction_id = txResult.insertId;

        const content = JSON.stringify({
            item_id, item_type, item_title,
            iso_poster_id, responder_id, responder_name,
            status: 'pending',
            transaction_id
        });
        const [msgResult] = await connection.query(
            "INSERT INTO message (chatroom_id, sender_id, message_content, message_type) VALUES (?, ?, ?, ?)",
            [chatroomId, responder_id, content, 'reserve_request']
        );

        const typeLabel = item_type === 'wanted_rent' ? 'rent' : 'sell';
        await connection.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_request', 'Someone can help!', ?, FALSE, ?, ?)`,
            [
                iso_poster_id,
                `${responder_name} can ${typeLabel} the item you're looking for: "${item_title}". Check your Chat Hub to respond.`,
                'chatroom', chatroomId
            ]
        );

        await connection.commit();
        res.json({ success: true, chatroom_id: chatroomId, message_id: msgResult.insertId });
    } catch (err) {
        await connection.rollback();
        console.error("sendISOResponse error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        connection.release();
    }
};

// Reserve 回應：accept / decline / withdraw
export const respondReserve = async (req, res) => {
    const { message_id, action } = req.body;
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();

        // FOR UPDATE locks the message row so concurrent accept/decline cannot race
        const [msgs] = await connection.query(
            "SELECT * FROM message WHERE message_id = ? AND message_type = 'reserve_request' FOR UPDATE",
            [message_id]
        );
        if (msgs.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, error: "Request not found" });
        }

        const data  = JSON.parse(msgs[0].message_content);
        const isISO = !!(data.iso_poster_id);

        if (data.status !== 'pending') {
            await connection.rollback();
            return res.status(409).json({ success: false, error: "Request is no longer pending" });
        }

        const newStatus = action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'withdrawn';
        await connection.query(
            "UPDATE message SET message_content = ? WHERE message_id = ?",
            [JSON.stringify({ ...data, status: newStatus }), message_id]
        );

        if (action === 'accept') {
            const tableMap = {
                sale: 'sale_item', rent: 'rent_item',
                wanted: 'wanted_item', wanted_rent: 'wanted_rent_item'
            };
            const table = tableMap[data.item_type];
            if (table) {
                await connection.query(
                    `UPDATE ${table} SET status = 'Reserved' WHERE item_id = ?`, [data.item_id]
                );
            }

            if (data.transaction_id) {
                await connection.query(
                    "UPDATE transactions SET status = 'confirmed' WHERE transaction_id = ?",
                    [data.transaction_id]
                );
            }

            const notifyId  = isISO ? data.responder_id : data.buyer_id;
            const acceptMsg = isISO
                ? (data.item_type === 'wanted_rent'
                    ? `Your offer to rent out "${data.item_title}" has been accepted! Meet up on campus to hand over the item.`
                    : `Your offer to sell "${data.item_title}" has been accepted! Meet up on campus to complete the transaction.`)
                : (data.item_type === 'rent'
                    ? `Your reserve request for "${data.item_title}" has been accepted! Meet up on campus to receive the item and start your rental.`
                    : `Your reserve request for "${data.item_title}" has been accepted! Meet up on campus to complete the transaction.`);

            await connection.query(
                `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
                 VALUES (?, 'trade_request', 'Request Accepted', ?, FALSE, ?, ?)`,
                [notifyId, acceptMsg, 'chatroom', msgs[0].chatroom_id]
            );

        } else if (action === 'decline') {
            const notifyId   = isISO ? data.responder_id : data.buyer_id;
            const declineMsg = isISO
                ? `Your offer for "${data.item_title}" was declined.`
                : `Your reserve request for "${data.item_title}" was declined.`;

            await connection.query(
                `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
                 VALUES (?, 'trade_request', 'Request Declined', ?, FALSE, ?, ?)`,
                [notifyId, declineMsg, 'chatroom', msgs[0].chatroom_id]
            );

        } else if (action === 'withdraw') {
            let notifyId;
            if (isISO) {
                notifyId = data.iso_poster_id;
            } else {
                // Use transactions table (more reliable than chatroom lookup)
                const [txRows] = await connection.query(
                    "SELECT seller_id FROM transactions WHERE transaction_id = ?", [data.transaction_id]
                );
                if (!txRows[0]) {
                    await connection.rollback();
                    return res.status(500).json({ success: false, error: "Transaction record not found" });
                }
                notifyId = txRows[0].seller_id;
            }
            const withdrawMsg = isISO
                ? `The offer for "${data.item_title}" was withdrawn.`
                : `The reserve request for "${data.item_title}" was withdrawn by the buyer.`;

            await connection.query(
                `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
                 VALUES (?, 'trade_request', 'Request Withdrawn', ?, FALSE, ?, ?)`,
                [notifyId, withdrawMsg, 'chatroom', msgs[0].chatroom_id]
            );
        }

        await connection.commit();
        res.json({ success: true });
    } catch (err) {
        await connection.rollback();
        console.error("respondReserve error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        connection.release();
    }
};

// 取消交易：任一方皆可，update status → transaction_cancelled，通知另一方
export const cancelTransaction = async (req, res) => {
    const { message_id, cancelled_by_id, cancelled_by_name } = req.body;
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();

        const [msgs] = await connection.query(
            "SELECT * FROM message WHERE message_id = ? AND message_type = 'reserve_request' FOR UPDATE",
            [message_id]
        );
        if (msgs.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, error: "Request not found" });
        }

        const data  = JSON.parse(msgs[0].message_content);
        const isISO = !!(data.iso_poster_id);

        if (data.status !== 'accepted') {
            await connection.rollback();
            return res.status(400).json({ success: false, error: "Transaction is not in accepted state" });
        }

        await connection.query(
            "UPDATE message SET message_content = ? WHERE message_id = ?",
            [JSON.stringify({ ...data, status: 'transaction_cancelled', cancelled_by_id, cancelled_by_name }), message_id]
        );

        if (data.transaction_id) {
            await connection.query(
                "UPDATE transactions SET status = 'cancelled' WHERE transaction_id = ?",
                [data.transaction_id]
            );
        }

        const tableMap = {
            sale: 'sale_item', rent: 'rent_item',
            wanted: 'wanted_item', wanted_rent: 'wanted_rent_item'
        };
        const table = tableMap[data.item_type];
        if (table) {
            await connection.query(
                `UPDATE ${table} SET status = 'Open' WHERE item_id = ?`, [data.item_id]
            );
        }

        let otherUserId;
        if (isISO) {
            otherUserId = String(cancelled_by_id) === String(data.iso_poster_id)
                ? data.responder_id : data.iso_poster_id;
        } else {
            const [chatroom] = await connection.query(
                "SELECT seller_id FROM chatroom WHERE chatroom_id = ?", [msgs[0].chatroom_id]
            );
            otherUserId = String(cancelled_by_id) === String(data.buyer_id)
                ? chatroom[0].seller_id : data.buyer_id;
        }

        await connection.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_request', 'Transaction Cancelled', ?, FALSE, ?, ?)`,
            [
                otherUserId,
                `The transaction for "${data.item_title}" was cancelled by ${cancelled_by_name}.`,
                'chatroom', msgs[0].chatroom_id
            ]
        );

        await connection.commit();
        res.json({ success: true });
    } catch (err) {
        await connection.rollback();
        console.error("cancelTransaction error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        connection.release();
    }
};

// 完成交易：只有買家可按，update status → transaction_completed，寫入 transactions，通知雙方
export const completeTransaction = async (req, res) => {
    const { message_id, buyer_id } = req.body;
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();

        const [msgs] = await connection.query(
            "SELECT * FROM message WHERE message_id = ? AND message_type = 'reserve_request' FOR UPDATE",
            [message_id]
        );
        if (msgs.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, error: "Request not found" });
        }

        const data  = JSON.parse(msgs[0].message_content);
        const isISO = !!(data.iso_poster_id);

        if (data.status !== 'accepted') {
            await connection.rollback();
            return res.status(400).json({ success: false, error: "Transaction is not in accepted state" });
        }

        const confirmerId = isISO ? data.iso_poster_id : data.buyer_id;
        if (String(confirmerId) !== String(buyer_id)) {
            await connection.rollback();
            return res.status(403).json({ success: false, error: "Only the buyer can mark as complete" });
        }

        await connection.query(
            "UPDATE message SET message_content = ? WHERE message_id = ?",
            [JSON.stringify({ ...data, status: 'transaction_completed' }), message_id]
        );

        if (data.transaction_id) {
            await connection.query(
                "UPDATE transactions SET status = 'completed' WHERE transaction_id = ?",
                [data.transaction_id]
            );
        }

        const tableMap = {
            sale: 'sale_item', rent: 'rent_item',
            wanted: 'wanted_item', wanted_rent: 'wanted_rent_item'
        };
        const table = tableMap[data.item_type];
        if (table) {
            await connection.query(
                `UPDATE ${table} SET status = 'Completed' WHERE item_id = ?`, [data.item_id]
            );
        }

        const notifyBuyer = isISO ? data.iso_poster_id : data.buyer_id;
        const [chatroomRows] = await connection.query(
            "SELECT seller_id FROM chatroom WHERE chatroom_id = ?", [msgs[0].chatroom_id]
        );
        const notifySeller = isISO ? data.responder_id : chatroomRows[0].seller_id;

        const reviewMsg = `Transaction for "${data.item_title}" is complete! Head to your transaction history to leave a review.`;
        await connection.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_remind_complete', 'Transaction Complete!', ?, FALSE, ?, ?),
                    (?, 'trade_remind_complete', 'Transaction Complete!', ?, FALSE, ?, ?)`,
            [
                notifyBuyer,  reviewMsg, 'chatroom', msgs[0].chatroom_id,
                notifySeller, reviewMsg, 'chatroom', msgs[0].chatroom_id
            ]
        );

        await connection.commit();
        res.json({ success: true });
    } catch (err) {
        await connection.rollback();
        console.error("completeTransaction error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        connection.release();
    }
};

// 租借確認：buyer 確認收到商品，item → Renting，通知 seller
export const confirmRentalStart = async (req, res) => {
    const { message_id, buyer_id } = req.body;
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();

        const [msgs] = await connection.query(
            "SELECT * FROM message WHERE message_id = ? AND message_type = 'reserve_request' FOR UPDATE",
            [message_id]
        );
        if (msgs.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, error: "Request not found" });
        }

        const data  = JSON.parse(msgs[0].message_content);
        const isISO = !!(data.iso_poster_id);

        if (data.status !== 'accepted') {
            await connection.rollback();
            return res.status(400).json({ success: false, error: "Transaction not in accepted state" });
        }

        const confirmerId = isISO ? data.iso_poster_id : data.buyer_id;
        if (String(confirmerId) !== String(buyer_id)) {
            await connection.rollback();
            return res.status(403).json({ success: false, error: "Only the renter can confirm rental start" });
        }

        await connection.query(
            "UPDATE message SET message_content = ? WHERE message_id = ?",
            [JSON.stringify({ ...data, status: 'rental_started' }), message_id]
        );

        const table = isISO ? 'wanted_rent_item' : 'rent_item';
        await connection.query(
            `UPDATE ${table} SET status = 'Renting' WHERE item_id = ?`, [data.item_id]
        );

        let notifyId;
        if (isISO) {
            notifyId = data.responder_id;
        } else {
            const [chatroom] = await connection.query(
                "SELECT seller_id FROM chatroom WHERE chatroom_id = ?", [msgs[0].chatroom_id]
            );
            notifyId = chatroom[0].seller_id;
        }

        await connection.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_request', 'Rental Started', ?, FALSE, ?, ?)`,
            [
                notifyId,
                `The renter has confirmed receipt of "${data.item_title}". The rental has begun.`,
                'chatroom', msgs[0].chatroom_id
            ]
        );

        await connection.commit();
        res.json({ success: true });
    } catch (err) {
        await connection.rollback();
        console.error("confirmRentalStart error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        connection.release();
    }
};

// 租借完成：seller 確認商品歸還，item → Open，transaction → completed，通知雙方
export const completeRental = async (req, res) => {
    const { message_id, seller_id } = req.body;
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();

        const [msgs] = await connection.query(
            "SELECT * FROM message WHERE message_id = ? AND message_type = 'reserve_request' FOR UPDATE",
            [message_id]
        );
        if (msgs.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, error: "Request not found" });
        }

        const data  = JSON.parse(msgs[0].message_content);
        const isISO = !!(data.iso_poster_id);

        if (data.status !== 'rental_started') {
            await connection.rollback();
            return res.status(400).json({ success: false, error: "Rental has not started yet" });
        }

        const renterId = isISO ? data.iso_poster_id : data.buyer_id;
        if (String(renterId) === String(seller_id)) {
            await connection.rollback();
            return res.status(403).json({ success: false, error: "Only the lender can complete the rental" });
        }

        await connection.query(
            "UPDATE message SET message_content = ? WHERE message_id = ?",
            [JSON.stringify({ ...data, status: 'transaction_completed' }), message_id]
        );

        if (data.transaction_id) {
            await connection.query(
                "UPDATE transactions SET status = 'completed' WHERE transaction_id = ?",
                [data.transaction_id]
            );
        }

        if (isISO) {
            await connection.query(
                "UPDATE wanted_rent_item SET status = 'Completed' WHERE item_id = ?", [data.item_id]
            );
        } else {
            await connection.query(
                "UPDATE rent_item SET status = 'Open' WHERE item_id = ?", [data.item_id]
            );
        }

        const notifyRenter = isISO ? data.iso_poster_id : data.buyer_id;
        const reviewMsg    = `The rental of "${data.item_title}" is complete! Head to your transaction history to leave a review.`;
        await connection.query(
            `INSERT INTO notification (user_id, type, title, content, is_read, source_type, source_id)
             VALUES (?, 'trade_remind_complete', 'Rental Complete!', ?, FALSE, ?, ?),
                    (?, 'trade_remind_complete', 'Rental Complete!', ?, FALSE, ?, ?)`,
            [
                notifyRenter, reviewMsg, 'chatroom', msgs[0].chatroom_id,
                seller_id,    reviewMsg, 'chatroom', msgs[0].chatroom_id
            ]
        );

        await connection.commit();
        res.json({ success: true });
    } catch (err) {
        await connection.rollback();
        console.error("completeRental error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        connection.release();
    }
};
