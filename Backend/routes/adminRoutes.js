import express from "express";
import adminController from "../controllers/adminController.js";

const router = express.Router();

// 獲取所有檢舉清單
router.get("/reports", adminController.getAllReports);

// 審核檢舉 (建議用 POST 或 PATCH)
router.post("/reports/review", adminController.reviewReport);

export default router;