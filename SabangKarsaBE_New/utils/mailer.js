const nodemailer = require("nodemailer");

const isMailConfigured = () =>
  ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "FRONTEND_URL"].every((name) => Boolean(process.env[name]));

function sendMail({ to, subject, text }) {
  const port = Number(process.env.SMTP_PORT) || 465;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  return transport.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
}

module.exports = { isMailConfigured, sendMail };
