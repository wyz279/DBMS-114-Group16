// middleware/roleMiddleware.js
export const verifyAdmin = (req, res, next) => {
  // Passport 驗證成功後，使用者資料會放在 req.user
  if (req.user && req.user.role === "admin") {
    next(); // 通過檢查，繼續執行後續 controller
  } else {
    return res.status(403).json({ success: false, message: "Forbidden: Admin access required" });
  }
};
