// Sends email through the mail server on this VPS (Postfix on 127.0.0.1:25, DKIM-signed).
// Only this machine may relay through it, so no password is needed. See server/email-setup.md.
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "127.0.0.1",
  port: Number(process.env.SMTP_PORT) || 25,
  secure: false,
  ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {}),
  tls: { servername: process.env.SMTP_TLS_NAME || "mail.impilomag.co.za" },
});

const FROM = process.env.EMAIL_FROM || "Impilo Magazine <no-reply@impilomag.co.za>";
const isEmail = (v) => typeof v === "string" && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const oneLine = (v, max = 200) => String(v ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

/** Send a plain-text email. Never throws: returns true or false. */
async function sendMail({ to, subject, text, replyTo, from = FROM, headers }) {
  if (!isEmail(to)) return false;
  try {
    await transporter.sendMail({ from, to, subject: oneLine(subject), text, ...(replyTo ? { replyTo } : {}), ...(headers ? { headers } : {}) });
    return true;
  } catch (err) {
    console.error("Mail error:", err.message);
    return false;
  }
}

module.exports = { sendMail, isEmail, oneLine };
