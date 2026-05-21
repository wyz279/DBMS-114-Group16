import express from "express";
import * as messageController from "../controllers/messageController.js";
import passport from "passport";

const router = express.Router();

// 傳送訊息
router.post("/send", passport.authenticate("jwt", { session: false }), messageController.sendMessage);

export default router;