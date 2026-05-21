import { Strategy as JwtStrategy, ExtractJwt } from "passport-jwt";
import pool from "../lib/mysql.js";

export const initPassport = (passport) => {
  const opts = {
    jwtFromRequest: ExtractJwt.fromAuthHeaderWithScheme("jwt"),
    secretOrKey: process.env.PASSPORT_SECRET,
  };

  passport.use(
    new JwtStrategy(opts, async (jwt_payload, done) => {
      try {
        const [rows] = await pool.execute(
          "SELECT * FROM user WHERE user_id = ?",
          [jwt_payload._id]
        );

        if (rows.length > 0) {
          return done(null, rows[0]);
        } else {
          return done(null, false);
        }
      } catch (error) {
        return done(error, false);
      }
    })
  );
};

