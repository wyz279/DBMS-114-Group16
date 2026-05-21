//這個檔案負責定義 API 的「門牌號碼」
import express from "express";
import multer from "multer";
import path from "path";
import * as itemController from "../controllers/itemController.js";
import passport from "passport";

const router = express.Router();

// Multer 設定 (維持在 Route 層處理檔案接收)
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, "uploads/"),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 } });

// 定義路由與 Controller 的對應
router.get("/", passport.authenticate("jwt", { session: false }), itemController.getItems);
router.post("/", passport.authenticate("jwt", { session: false }), upload.array("images", 5), itemController.createItem);
router.put("/:id", passport.authenticate("jwt", { session: false }), upload.array("images", 5), itemController.updateItem);
router.delete("/:id", passport.authenticate("jwt", { session: false }), itemController.deleteItem);
router.get("/categories", passport.authenticate("jwt", { session: false }), itemController.getCategories);
router.get("/display", passport.authenticate("jwt", { session: false }), itemController.getDisplayItems);

console.log("itemRoutes loaded");

export default router;
