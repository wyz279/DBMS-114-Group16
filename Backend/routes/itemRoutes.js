import express from "express";
import multer from "multer";
import path from "path";
import * as itemController from "../controllers/itemController.js";
import passport from "passport";

const router = express.Router();

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, "uploads/"),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

function uploadMiddleware(req, res, next) {
    upload.array("images", 5)(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE')  return res.status(400).json({ success: false, error: 'Each image must be under 5 MB.' });
            if (err.code === 'LIMIT_FILE_COUNT') return res.status(400).json({ success: false, error: 'Maximum 5 images per upload.' });
            return res.status(400).json({ success: false, error: `Upload error: ${err.message}` });
        }
        if (err) return res.status(500).json({ success: false, error: err.message });
        next();
    });
}

router.get("/detail",      itemController.getItemDetail);
router.get("/categories",  itemController.getCategories);
router.get("/display",     itemController.getDisplayItems);
router.get("/",            passport.authenticate("jwt", { session: false }), itemController.getItems);
router.post("/",           passport.authenticate("jwt", { session: false }), uploadMiddleware, itemController.createItem);
router.put("/:id",         passport.authenticate("jwt", { session: false }), uploadMiddleware, itemController.updateItem);
router.delete("/:id",      passport.authenticate("jwt", { session: false }), itemController.deleteItem);

console.log("itemRoutes loaded");

export default router;