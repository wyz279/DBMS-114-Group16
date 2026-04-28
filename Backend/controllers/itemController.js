//存放所有的 Raw SQL 邏輯與業務處理
import mysqlConnectionPool from "../lib/mysql.js";

// 1. 獲取商品列表 (GET) - 專門給個人管理頁面使用
export const getItems = async (req, res) => {
    console.log("Personal items API hit"); // 確保這是個人頁面觸發的
    try {
        const userId = req.query.user_id;
        // 確保 user_id 存在，否則預設不抓資料或抓全部
        const whereClause = userId ? `WHERE user_id = ?` : "WHERE 1=1";
        const params = userId ? [userId, userId, userId, userId] : [];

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
                GROUP_CONCAT(img.image_file) AS images_str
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
            case 'sale': tableName = 'sale_item'; columns += ", price"; placeholders += ", ?"; values.push(prices.price || 0); break;
            case 'wanted': tableName = 'wanted_item'; columns += ", price_min, price_max"; placeholders += ", ?, ?"; values.push(prices.price_min || 0, prices.price_max || 0); break;
            case 'rent': tableName = 'rent_item'; columns += ", daily_rent, deposit"; placeholders += ", ?, ?"; values.push(prices.daily_rent || 0, prices.deposit || 0); break;
            case 'wanted_rent': tableName = 'wanted_rent_item'; columns += ", daily_rent_min, daily_rent_max, deposit_min, deposit_max"; placeholders += ", ?, ?, ?, ?"; values.push(prices.daily_rent_min || 0, prices.daily_rent_max || 0, prices.deposit_min || 0, prices.deposit_max || 0); break;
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
export const updateItem = async (req, res) => {
    const connection = await mysqlConnectionPool.getConnection();
    try {
        await connection.beginTransaction();
        const itemId = req.params.id;
        const { item_type, title, category_id, description, ...prices } = req.body;
        const files = req.files; // 獲取新上傳的檔案

        // 1. 更新商品文字資訊 (維持你原本的 switch 邏輯)
        let tableName = "";
        let updateFields = "title = ?, category_id = ?, description = ?";
        let values = [title, category_id || null, description || ""];

        switch(item_type) {
            case 'sale': tableName = 'sale_item'; updateFields += ", price = ?"; values.push(prices.price || 0); break;
            case 'wanted': tableName = 'wanted_item'; updateFields += ", price_min = ?, price_max = ?"; values.push(prices.price_min || 0, prices.price_max || 0); break;
            case 'rent': tableName = 'rent_item'; updateFields += ", daily_rent = ?, deposit = ?"; values.push(prices.daily_rent || 0, prices.deposit || 0); break;
            case 'wanted_rent': tableName = 'wanted_rent_item'; updateFields += ", daily_rent_min = ?, daily_rent_max = ?, deposit_min = ?, deposit_max = ?"; values.push(prices.daily_rent_min || 0, prices.daily_rent_max || 0, prices.deposit_min || 0, prices.deposit_max || 0); break;
        }

        values.push(itemId);
        const sql = `UPDATE ${tableName} SET ${updateFields} WHERE item_id = ?`;
        await connection.query(sql, values);

        // 2. 核心修正：處理圖片替換 (只有當有新檔案上傳時執行)
        if (files && files.length > 0) {
            // A. 刪除該商品的舊圖片紀錄
            await connection.query("DELETE FROM item_image WHERE item_id = ? AND item_type = ?", [itemId, item_type]);

            // B. 插入新上傳的圖片檔名
            for (let file of files) {
                await connection.query(
                    "INSERT INTO item_image (image_file, item_id, item_type) VALUES (?, ?, ?)", 
                    [file.filename, itemId, item_type]
                );
            }
        }

        await connection.commit();
        res.json({ success: true });
    } catch (error) {
        if (connection) await connection.rollback();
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

// [根據前端需求新增] 功能：首頁陳列、關鍵字搜尋 (LIKE)、分類篩選
// 功能：首頁公開商品陳列 (不限制 user_id)
// itemController.js 內的 getDisplayItems 函式
// itemController.js 內的 getDisplayItems 函式
export const getDisplayItems = async (req, res) => {
    try {
        const { search, category_id, item_type } = req.query;
        let subWhere = "WHERE 1=1";
        let subParams = [];

        if (search) {
            subWhere += ` AND title LIKE ?`;
            subParams.push(`%${search}%`);
        }
        
        if (category_id) {
            // 修正：IN 子查詢有兩個問號
            subWhere += ` AND (category_id = ? OR category_id IN (SELECT category_id FROM category WHERE parent_id = ?))`;
            subParams.push(category_id, category_id);
        }

        // 核心修正：finalParams 必須是 subParams 的四倍 (對應 4 個 UNION)
        const finalParams = [...subParams, ...subParams, ...subParams, ...subParams];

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
            
            ${item_type && item_type !== 'all' ? "WHERE all_items.item_type = ?" : ""}
            GROUP BY all_items.item_id, all_items.item_type
            ORDER BY create_date DESC
        `;

        if (item_type && item_type !== 'all') {
            finalParams.push(item_type);
        }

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