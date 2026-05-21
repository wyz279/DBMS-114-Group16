// config/passport.js
const JwtStrategy = require("passport-jwt").Strategy;
const ExtractJwt = require("passport-jwt").ExtractJwt;
const pool = require("../lib/mysql.js"); // 你們的 MySQL 連線

module.exports = (passport) => {
  const opts = {
    jwtFromRequest: ExtractJwt.fromAuthHeaderWithScheme("jwt"), // 前端要帶 Authorization: jwt <token>
    secretOrKey: process.env.PASSPORT_SECRET,
  };

  passport.use(
    new JwtStrategy(opts, async (jwt_payload, done) => {
      try {
        const [rows] = await pool.execute(
          "SELECT * FROM user WHERE user_id = ?",
          [jwt_payload._id] // 登入時簽發 token 要打包 _id
        );

        if (rows.length > 0) {
          return done(null, rows[0]); // 驗證成功 → 存進 req.user
        } else {
          return done(null, false); // 驗證失敗
        }
      } catch (error) {
        return done(error, false);
      }
    })
  );
};
