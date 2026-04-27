import express from "express";
import * as authController from "../controllers/authController.js";

const router = express.Router();

// 註冊
router.post("/signup", authController.signup);

// 登入
router.post("/login", authController.login);

console.log("authRoutes loaded");

export default router;