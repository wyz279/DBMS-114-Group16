//這個檔案負責定義 API 的「門牌號碼」
import express from "express";
import multer from "multer";
import path from "path";
import * as itemController from "../controllers/itemController.js";

const router = express.Router();

// Multer 設定 (維持在 Route 層處理檔案接收)
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 } });

// 定義路由與 Controller 的對應
router.get("/", itemController.getItems);
router.post("/", upload.array("images", 5), itemController.createItem);
router.put("/:id", upload.array("images", 5), itemController.updateItem);
router.delete("/:id", itemController.deleteItem);
router.get("/categories", itemController.getCategories);
router.get("/display", itemController.getDisplayItems);

console.log("itemRoutes loaded");

export default router;