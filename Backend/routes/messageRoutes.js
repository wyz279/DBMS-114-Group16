import express from "express";
import multer from "multer";
import path from "path";
import * as messageController from "../controllers/messageController.js";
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

router.post("/send",         passport.authenticate("jwt", { session: false }), messageController.sendMessage);
router.post("/upload-image", passport.authenticate("jwt", { session: false }), upload.single("image"), messageController.uploadImage);
router.get("/unread/:userId", passport.authenticate("jwt", { session: false }), messageController.getUnreadCount);

export default router;