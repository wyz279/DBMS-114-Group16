import express from "express";
import adminController from "../controllers/adminController.js";
import passport from "passport";
import { verifyAdmin } from "../middleware/roleMiddleware.js";

const router = express.Router();

// 獲取所有檢舉清單
router.get("/reports", passport.authenticate("jwt", { session: false }), verifyAdmin, adminController.getAllReports);

// 審核檢舉
router.post("/reports/review", passport.authenticate("jwt", { session: false }), verifyAdmin, adminController.reviewReport);

export default router;

/*測試用版本，繞過管理員身分驗證
import express from "express";
import adminController from "../controllers/adminController.js";

const router = express.Router();

router.get("/reports", adminController.getAllReports);
router.post("/reports/review", adminController.reviewReport);

export default router;*/
