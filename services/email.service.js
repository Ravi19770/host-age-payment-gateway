const nodemailer = require("nodemailer");
const logger = require("../config/logger");

const requiredEnv = [
  "SMTP_HOST",
  "SMTP_PORT",
  "EMAIL",
  "EMAIL_PASSWORD",
];

requiredEnv.forEach((key) => {
  if (!process.env[key]) {
    throw new Error(`Missing environment variable: ${key}`);
  }
});

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: Number(process.env.SMTP_PORT) === 465,

  pool: true,
  maxConnections: 5,
  maxMessages: 100,

  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,

  auth: {
    user: process.env.EMAIL,
    pass: process.env.EMAIL_PASSWORD,
  },
});

async function sendEmail({
  to,
  subject,
  html,
  attachments = [],
}) {
  if (!to) {
    throw new Error("Recipient email is required");
  }

  return transporter.sendMail({
    from: `"Host-Age" <${process.env.EMAIL}>`,
    to,
    subject,
    html,
    attachments,
  });
  async function sendEmail({
  to,
  subject,
  html,
  text,
  attachments = [],
}) {
  if (!to) {
    throw new Error("Recipient email is required");
  }

  return transporter.sendMail({
    from: `"Host-Age" <${process.env.EMAIL}>`,
    to,
    subject,
    text,
    html,
    attachments,
  });
  
}

}

module.exports = {
  sendEmail,
  transporter,
};