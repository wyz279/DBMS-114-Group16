import express from "express";
import * as chatroomController from "../controllers/chatroomController.js";
import passport from "passport";

const router = express.Router();

// 建立聊天室
router.post("/create", passport.authenticate("jwt", { session: false }), chatroomController.createChatroom);

// 查詢使用者的聊天室列表 
router.get("/list/:userId", passport.authenticate("jwt", { session: false }), chatroomController.getChatrooms);

// 查詢聊天室的訊息紀錄
router.get("/:chatroomId/messages", passport.authenticate("jwt", { session: false }), chatroomController.getMessages);

export default router;
