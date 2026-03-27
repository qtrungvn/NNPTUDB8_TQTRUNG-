const nodemailer = require("nodemailer");

function isMailConfigured() {
    return Boolean(process.env.MAILTRAP_USER && process.env.MAILTRAP_PASS);
}

function buildAccountPasswordTemplate(username, password) {
    let bannerSvg = encodeURIComponent(`
        <svg xmlns="http://www.w3.org/2000/svg" width="600" height="180" viewBox="0 0 600 180">
            <defs>
                <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#0f766e" />
                    <stop offset="100%" stop-color="#1d4ed8" />
                </linearGradient>
            </defs>
            <rect width="600" height="180" rx="24" fill="url(#bg)" />
            <text x="40" y="78" font-size="32" font-family="Arial, sans-serif" fill="#ffffff" font-weight="700">
                Welcome to NNPTUD-C6
            </text>
            <text x="40" y="120" font-size="20" font-family="Arial, sans-serif" fill="#dbeafe">
                Your account is ready to use
            </text>
        </svg>
    `);

    return `
        <div style="background:#f4f7fb;padding:24px;font-family:Arial,sans-serif;color:#0f172a;">
            <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
                <img src="data:image/svg+xml;charset=UTF-8,${bannerSvg}" alt="Account information" style="display:block;width:100%;height:auto;" />
                <div style="padding:24px;">
                    <h2 style="margin:0 0 12px;">Thong tin tai khoan cua ban</h2>
                    <p style="margin:0 0 16px;line-height:1.6;">Xin chao <strong>${username}</strong>, tai khoan da duoc tao thanh cong. Hay dang nhap va doi mat khau som nhat co the.</p>
                    <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:16px;margin-bottom:16px;">
                        <p style="margin:0 0 8px;"><strong>Username:</strong> ${username}</p>
                        <p style="margin:0;"><strong>Password tam thoi:</strong> ${password}</p>
                    </div>
                    <p style="margin:0;color:#475569;line-height:1.6;">Neu ban khong yeu cau tai khoan nay, vui long lien he quan tri vien.</p>
                </div>
            </div>
        </div>
    `;
}

// Create a transporter using Ethereal test credentials.
// For production, replace with your actual SMTP server details.
const transporter = nodemailer.createTransport({
    host: process.env.MAILTRAP_HOST || "sandbox.smtp.mailtrap.io",
    port: Number(process.env.MAILTRAP_PORT || 25),
    secure: false, // Use true for port 465, false for port 587
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 5000,
    auth: {
        user: process.env.MAILTRAP_USER || "",
        pass: process.env.MAILTRAP_PASS || "",
    },
});
//http://localhost:3000/api/v1/auth/resetpassword/a87edf6812f235e997c7b751422e6b2f5cd95aa994c55ebeeb931ca67214d645

// Send an email using async/await;
module.exports = {
    sendMail: async function (to,url) {
        const info = await transporter.sendMail({
            from: 'admin@hehehe.com',
            to: to,
            subject: "reset pass",
            text: "click vo day de doi pass", // Plain-text version of the message
            html: "click vo <a href="+url+">day</a> de doi pass", // HTML version of the message
        });
    },
    sendAccountPasswordMail: async function (to, username, password) {
        if (!isMailConfigured()) {
            throw new Error("Mailtrap credentials are not configured");
        }
        const info = await transporter.sendMail({
            from: process.env.MAIL_FROM || 'admin@hehehe.com',
            to: to,
            subject: "Thong tin tai khoan moi",
            text: `Tai khoan ${username} da duoc tao. Password tam thoi: ${password}`,
            html: buildAccountPasswordTemplate(username, password),
        });
        return info;
    }
}
