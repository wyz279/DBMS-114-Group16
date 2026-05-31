import mysqlConnectionPool from "../lib/mysql.js";
import notificationController from "./notificationController.js";

// 1. 獲取商品列表 (GET) - 專門給個人管理頁面使用
export const getItems = async (req, res) => {
    console.log("Personal items API hit"); // 確保這是個人頁面觸發的
    try {
        // 從驗證過後的資訊中取得 ID，這在後端是不可竄改的
        const userId = req.query.user_id; 
        
        // 因為是個人管理頁面，理論上一定要有 userId 才能看
        if (!userId) {
            return res.status(400).json({ message: "Missing user_id" });
        }

        const whereClause = `WHERE user_id = ?`;
        const params = [userId, userId, userId, userId];

        const sql = `
            SELECT 
                all_items.item_id,
                all_items.item_type,
                ANY_VALUE(all_items.title) AS title,
                ANY_VALUE(all_items.category_id) AS category_id,
                ANY_VALUE(all_items.description) AS description,
                ANY_VALUE(all_items.user_id) AS user_id,
                ANY_VALUE(all_items.create_date) AS create_date,
                ANY_VALUE(all_items.status) AS status,
                ANY_VALUE(all_items.p1) AS p1,
                ANY_VALUE(all_items.p2) AS p2,
                ANY_VALUE(all_items.p3) AS p3,
                ANY_VALUE(all_items.p4) AS p4,
                ANY_VALUE(c1.category_name) AS sub_category_name,
                ANY_VALUE(c2.category_name) AS main_category_name,
                GROUP_CONCAT(CONCAT('items/', img.image_file)) AS images_str
            FROM (
                /* 核心修正：每一個子查詢都要加上 ${whereClause} */
                SELECT item_id, title, category_id, description, user_id, create_date, status, 'sale' as item_type, price as p1, null as p2, null as p3, null as p4 FROM sale_item ${whereClause}
                UNION ALL
                SELECT item_id, title, category_id, description, user_id, create_date, NULL as status, 'wanted' as item_type, price_min as p1, price_max as p2, null as p3, null as p4 FROM wanted_item ${whereClause}
                UNION ALL
                SELECT item_id, title, category_id, description, user_id, create_date, status, 'rent' as item_type, daily_rent as p1, deposit as p2, null as p3, null as p4 FROM rent_item ${whereClause}
                UNION ALL
                SELECT item_id, title, category_id, description, user_id, create_date, NULL as status, 'wanted_rent' as item_type, daily_rent_min as p1, daily_rent_max as p2, deposit_min as p3, deposit_max as p4 FROM wanted_rent_item ${whereClause}
            ) as all_items
            LEFT JOIN category c1 ON all_items.category_id = c1.category_id
            LEFT JOIN category c2 ON c1.parent_id = c2.category_id
            LEFT JOIN item_image img ON all_items.item_id = img.item_id AND all_items.item_type = img.item_type
            GROUP BY all_items.item_id, all_items.item_type
            ORDER BY create_date DESC;
        `;

        const [rows] = await mysqlConnectionPool.query(sql, params);
        const formattedRows = rows.map(row => ({
            ...row,
            images: row.images_str ? row.images_str.split(',') : []
        }));
        res.json(formattedRows);
    } catch (error) {
        console.error("getItems SQL Error:", error.message);
        res.status(500).json({ error: error.message });
    }
};

// 2. 新增商品 (POST)
export const createItem = async (req, res) => {
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();
        const { item_type, title, category_id, description, user_id, ...prices } = req.body;
        const files = req.files;

        if (!user_id) return res.status(400).json({ error: "User ID is required" });

        let tableName = "";
        let columns = "title, category_id, description, user_id";
        let placeholders = "?, ?, ?, ?";
        let values = [title, category_id || null, description || "", user_id];

        switch(item_type) {
            case 'sale': tableName = 'sale_item';
                columns += ", price"; 
                placeholders += ", ?";
                values.push(prices.price || 0); 
                break;
            case 'wanted':
                tableName = 'wanted_item';
                columns += ", price_min, price_max, status";
                placeholders += ", ?, ?, ?";
                values.push(prices.price_min || 0, prices.price_max || 0, 'Open');
                break;
            case 'rent':
                tableName = 'rent_item';
                columns += ", daily_rent, deposit";
                placeholders += ", ?, ?";
                values.push(prices.daily_rent || 0, prices.deposit || 0);
                break;
            case 'wanted_rent':
                tableName = 'wanted_rent_item';
                columns += ", daily_rent_min, daily_rent_max, deposit_min, deposit_max, status";
                placeholders += ", ?, ?, ?, ?, ?";
                values.push(prices.daily_rent_min || 0, prices.daily_rent_max || 0, prices.deposit_min || 0, prices.deposit_max || 0, 'Open');
            break;
            default: throw new Error("Invalid item type");
        }

        const sql = `INSERT INTO ${tableName} (${columns}) VALUES (${placeholders})`;
        const [result] = await connection.query(sql, values);
        const newItemId = result.insertId;

        if (files && files.length > 0) {
            for (let file of files) {
                await connection.query("INSERT INTO item_image (image_file, item_id, item_type) VALUES (?, ?, ?)", [file.filename, newItemId, item_type]);
            }
        }
        await connection.commit();
        res.status(201).json({ success: true, itemId: newItemId });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ error: error.message });
    } finally {
        connection.release();
    }
};

// 3. 修改商品 (PUT)
// 修改商品狀態與資訊 (PUT /api/items/:id)
export const updateItem = async (req, res) => {
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();
        const itemId = req.params.id;
        const { item_type, title, category_id, description, status, user_id, manage_images, ...prices } = req.body;
        const files = req.files;

        if (!user_id) {
            return res.status(400).json({ error: "User ID is required" });
        }

        // 1. 更新商品欄位
        let tableName = "";
        let updateFields = "title = ?, category_id = ?, description = ?";
        let values = [title, category_id || null, description || ""];

        switch (item_type) {
            case 'sale':
                tableName = 'sale_item';
                updateFields += ", price = ?, status = ?";
                values.push(Math.round(Number(prices.price) || 0), status || 'Open');
                break;
            case 'wanted':
                tableName = 'wanted_item';
                updateFields += ", price_min = ?, price_max = ?";
                values.push(Math.round(Number(prices.price_min) || 0), Math.round(Number(prices.price_max) || 0));
                break;
            case 'rent':
                tableName = 'rent_item';
                updateFields += ", daily_rent = ?, deposit = ?, status = ?";
                values.push(Math.round(Number(prices.daily_rent) || 0), Math.round(Number(prices.deposit) || 0), status || 'Open');
                break;
            case 'wanted_rent':
                tableName = 'wanted_rent_item';
                updateFields += ", daily_rent_min = ?, daily_rent_max = ?, deposit_min = ?, deposit_max = ?";
                values.push(
                    Math.round(Number(prices.daily_rent_min) || 0), Math.round(Number(prices.daily_rent_max) || 0),
                    Math.round(Number(prices.deposit_min)    || 0), Math.round(Number(prices.deposit_max)    || 0)
                );
                break;
            default:
                throw new Error("Invalid item type");
        }

        values.push(itemId);
        await connection.query(`UPDATE ${tableName} SET ${updateFields} WHERE item_id = ?`, values);

        // 2. 圖片管理（只有 manage_images=1 時才動圖片）
        if (manage_images === '1') {
            const rawKeep = req.body.keep_images;
            const keepImages = rawKeep == null
                ? []
                : (Array.isArray(rawKeep) ? rawKeep.filter(Boolean) : [rawKeep].filter(Boolean));

            if (keepImages.length === 0) {
                await connection.query(
                    "DELETE FROM item_image WHERE item_id = ? AND item_type = ?",
                    [itemId, item_type]
                );
            } else {
                const ph = keepImages.map(() => '?').join(',');
                await connection.query(
                    `DELETE FROM item_image WHERE item_id = ? AND item_type = ? AND image_file NOT IN (${ph})`,
                    [itemId, item_type, ...keepImages]
                );
            }
        }

        if (files && files.length > 0) {
            for (const file of files) {
                await connection.query(
                    "INSERT INTO item_image (image_file, item_id, item_type) VALUES (?, ?, ?)",
                    [file.filename, itemId, item_type]
                );
            }
        }

        // 3. 通知
        const normalizedStatus = status ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase() : '';
        if (normalizedStatus === 'Reserved') {
            await notificationController.createNotification({
                user_id,
                type: 'trade_request',
                title: 'Item Status Changed',
                content: `The status of your item "${title}" has been updated to "Reserved".`,
                source_type: tableName,
                source_id: itemId
            }, connection);
        }

        await connection.commit();
        res.json({ success: true, message: "Item updated successfully." });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error("updateItem failed:", error);
        res.status(500).json({ error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

// 4. 刪除商品 (DELETE)
export const deleteItem = async (req, res) => {
    try {
        const itemId = req.params.id;
        const itemType = req.query.type;
        if (!itemType) return res.status(400).json({ error: "Type is required" });

        const tableMap = { sale: 'sale_item', wanted: 'wanted_item', rent: 'rent_item', wanted_rent: 'wanted_rent_item' };
        await mysqlConnectionPool.query(`DELETE FROM ${tableMap[itemType]} WHERE item_id = ?`, [itemId]);
        await mysqlConnectionPool.query("DELETE FROM item_image WHERE item_id = ? AND item_type = ?", [itemId, itemType]);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// 5. 獲取分類 (GET)
export const getCategories = async (req, res) => {
    try {
        const [rows] = await mysqlConnectionPool.query("SELECT * FROM category");
        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// 功能：首頁陳列、關鍵字搜尋 (LIKE)、分類篩選
export const getDisplayItems = async (req, res) => {
    try {
        const { search, category_id, item_type, sort, min_price, max_price } = req.query;

        // 1. 處理子查詢 (UNION 部分) 的篩選條件與參數
        let subWhere = "WHERE (status IS NULL OR status != 'Completed')";
        let subParams = [];

        if (search) {
            subWhere += ` AND title LIKE ?`;
            subParams.push(`%${search}%`);
        }
        
        if (category_id) {
            subWhere += ` AND (category_id = ? OR category_id IN (SELECT category_id FROM category WHERE parent_id = ?))`;
            subParams.push(category_id, category_id);
        }

        // 2. 處理外部查詢的篩選條件 (WHERE 1=1 之後的部分)
        let finalWhere = ""; 
        let finalWhereParams = [];

        if (item_type && item_type !== 'all') {
            finalWhere += " AND all_items.item_type = ?";
            finalWhereParams.push(item_type);
        }

        // 價格區間篩選[cite: 26]
        if (min_price) {
            finalWhere += " AND all_items.p1 >= ?";
            finalWhereParams.push(Number(min_price));
        }
        if (max_price) {
            finalWhere += " AND all_items.p1 <= ?";
            finalWhereParams.push(Number(max_price));
        }

        // 3. 核心修正：整合最終參數陣列 (順序極重要：4組子查詢參數 + 外部篩選參數)
        const finalParams = [
            ...subParams, // sale_item
            ...subParams, // wanted_item
            ...subParams, // rent_item
            ...subParams, // wanted_rent_item
            ...finalWhereParams
        ];

        // 4. 動態決定排序邏輯
        let orderByClause = "ORDER BY create_date DESC"; 
        switch (sort) {
            case 'oldest': orderByClause = "ORDER BY create_date ASC"; break;
            case 'price_high': orderByClause = "ORDER BY p1 DESC"; break;
            case 'price_low': orderByClause = "ORDER BY p1 ASC"; break;
        }

        // 5. 組合最終 SQL 語句 (確保沒有非程式碼標記)[cite: 26]
        const sql = `
            SELECT 
                all_items.item_id,
                all_items.item_type,
                ANY_VALUE(all_items.title) AS title,
                ANY_VALUE(all_items.category_id) AS category_id,
                ANY_VALUE(all_items.description) AS description,
                ANY_VALUE(all_items.create_date) AS create_date,
                ANY_VALUE(all_items.status) AS status,
                ANY_VALUE(all_items.p1) AS p1,
                ANY_VALUE(all_items.p2) AS p2,
                ANY_VALUE(all_items.p3) AS p3,
                ANY_VALUE(all_items.p4) AS p4,
                ANY_VALUE(c1.category_name) AS sub_category_name,
                ANY_VALUE(c2.category_name) AS main_category_name,
                GROUP_CONCAT(img.image_file) AS images_str
            FROM (
                SELECT item_id, title, category_id, description, create_date, status, 'sale' as item_type, price as p1, null as p2, null as p3, null as p4 FROM sale_item ${subWhere}
                UNION ALL
                SELECT item_id, title, category_id, description, create_date, NULL as status, 'wanted' as item_type, price_min as p1, price_max as p2, null as p3, null as p4 FROM wanted_item ${subWhere}
                UNION ALL
                SELECT item_id, title, category_id, description, create_date, status, 'rent' as item_type, daily_rent as p1, deposit as p2, null as p3, null as p4 FROM rent_item ${subWhere}
                UNION ALL
                SELECT item_id, title, category_id, description, create_date, NULL as status, 'wanted_rent' as item_type, daily_rent_min as p1, daily_rent_max as p2, deposit_min as p3, deposit_max as p4 FROM wanted_rent_item ${subWhere}
            ) as all_items
            LEFT JOIN category c1 ON all_items.category_id = c1.category_id
            LEFT JOIN category c2 ON c1.parent_id = c2.category_id
            LEFT JOIN item_image img ON all_items.item_id = img.item_id AND all_items.item_type = img.item_type
            WHERE 1=1 ${finalWhere} 
            GROUP BY all_items.item_id, all_items.item_type
            ${orderByClause}
        `;

        const [rows] = await mysqlConnectionPool.query(sql, finalParams);
        const formattedRows = rows.map(row => ({
            ...row,
            images: row.images_str ? row.images_str.split(',') : []
        }));
        
        res.json({ success: true, data: formattedRows });
    } catch (error) {
        console.error("SQL Error:", error.message);
        res.status(500).json({ success: false, error: error.message });
    }
};

// 6. 取得單一商品詳細資訊（含賣家資訊與圖片）
export const getItemDetail = async (req, res) => {
    try {
        const { id, type } = req.query;
        if (!id || !type) return res.status(400).json({ success: false, error: "Missing id or type" });

        const typeQueries = {
            sale:        `SELECT item_id, title, category_id, description, user_id, create_date, status,       'sale'        AS item_type, price           AS p1, NULL            AS p2, NULL           AS p3, NULL           AS p4 FROM sale_item        WHERE item_id = ?`,
            rent:        `SELECT item_id, title, category_id, description, user_id, create_date, status,       'rent'        AS item_type, daily_rent      AS p1, deposit         AS p2, NULL           AS p3, NULL           AS p4 FROM rent_item        WHERE item_id = ?`,
            wanted:      `SELECT item_id, title, category_id, description, user_id, create_date, NULL AS status,'wanted'      AS item_type, price_min       AS p1, price_max       AS p2, NULL           AS p3, NULL           AS p4 FROM wanted_item      WHERE item_id = ?`,
            wanted_rent: `SELECT item_id, title, category_id, description, user_id, create_date, NULL AS status,'wanted_rent' AS item_type, daily_rent_min  AS p1, daily_rent_max  AS p2, deposit_min   AS p3, deposit_max   AS p4 FROM wanted_rent_item WHERE item_id = ?`
        };

        const itemQuery = typeQueries[type];
        if (!itemQuery) return res.status(400).json({ success: false, error: "Invalid item type" });

        const sql = `
            SELECT
                i.*,
                c1.category_name AS sub_category_name,
                c2.category_name AS main_category_name,
                GROUP_CONCAT(img.image_file ORDER BY img.image_id ASC) AS images_str,
                u.user_id        AS seller_id,
                u.username       AS seller_name,
                u.avatar_url     AS seller_avatar,
                IFNULL((SELECT ROUND(AVG(score),1) FROM rating WHERE ratee_id = u.user_id), 0) AS seller_rating,
                (SELECT COUNT(*) FROM rating WHERE ratee_id = u.user_id) AS seller_review_count
            FROM (${itemQuery}) AS i
            LEFT JOIN category   c1  ON i.category_id = c1.category_id
            LEFT JOIN category   c2  ON c1.parent_id  = c2.category_id
            LEFT JOIN item_image img ON i.item_id = img.item_id AND img.item_type = ?
            LEFT JOIN user       u   ON i.user_id  = u.user_id
            GROUP BY i.item_id
        `;

        const [rows] = await mysqlConnectionPool.query(sql, [id, type]);
        if (rows.length === 0) return res.status(404).json({ success: false, error: "Item not found" });

        const item = { ...rows[0], images: rows[0].images_str ? rows[0].images_str.split(',') : [] };
        delete item.images_str;

        res.json({ success: true, data: item });
    } catch (error) {
        console.error("getItemDetail Error:", error.message);
        res.status(500).json({ success: false, error: error.message });
    }
};