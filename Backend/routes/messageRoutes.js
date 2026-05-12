import express from "express";
import * as messageController from "../controllers/messageController.js";

const router = express.Router();

// 傳送訊息
router.post("/send", messageController.sendMessage);

export default router;