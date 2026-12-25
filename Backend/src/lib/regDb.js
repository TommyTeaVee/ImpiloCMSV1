// The registration database (model applications from apply.impilomag.co.za).
// .env: REG_DATABASE_URL=postgresql://admin:…@localhost:5432/magazinedb   (same value as DATABASE_URL in /root/ImpilRegForm/Backend/.env)
const { Pool } = require("pg");

let pool = null;
function regDb() {
  const url = process.env.REG_DATABASE_URL;
  if (!url) {
    const err = new Error("REG_DATABASE_URL is not set in the CMS backend's .env");
    err.status = 503;
    throw err;
  }
  if (!pool) pool = new Pool({ connectionString: url.split("?")[0], max: 3 });
  return pool;
}

module.exports = { regDb };
