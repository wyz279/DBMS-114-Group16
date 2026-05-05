import express from "express";
import * as chatroomController from "../controllers/chatroomController.js";

const router = express.Router();

// 建立聊天室
router.post("/create", chatroomController.createChatroom);

// 查詢使用者的聊天室列表
router.get("/list/:userId", chatroomController.getChatrooms);

// 查詢聊天室的訊息紀錄
router.get("/:chatroomId/messages", chatroomController.getMessages);

export default router;