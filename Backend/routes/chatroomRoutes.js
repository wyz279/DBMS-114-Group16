import express from "express";
import {
    createChatroom,
    getChatrooms,
    getMessages,
    findOrCreateChatroom,
    sendReserveRequest,
    respondReserve
} from "../controllers/chatroomController.js";
import passport from "passport";

const router = express.Router();

router.post("/create",              passport.authenticate("jwt", { session: false }), createChatroom);
router.post("/find-or-create",      passport.authenticate("jwt", { session: false }), findOrCreateChatroom);
router.post("/reserve",             passport.authenticate("jwt", { session: false }), sendReserveRequest);
router.post("/reserve/respond",     passport.authenticate("jwt", { session: false }), respondReserve);
router.get("/list/:userId",         passport.authenticate("jwt", { session: false }), getChatrooms);
router.get("/:chatroomId/messages", passport.authenticate("jwt", { session: false }), getMessages);

export default router;