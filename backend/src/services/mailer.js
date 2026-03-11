// backend/src/services/mailer.js
import nodemailer from 'nodemailer';

function createTransport() {
  // Gmail — set SMTP_USER and SMTP_PASS in .env
  // For Gmail: enable 2FA then generate an App Password at
  // https://myaccount.google.com/apppasswords
  return nodemailer.createTransport({
    host:   process.env.SMTP_HOST   || 'smtp.gmail.com',
    port:   parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

export async function sendClipsReadyEmail({ to, jobTitle, jobId, clipCount }) {
  // Skip if email not configured
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.log(`[mailer] SMTP not configured — skipping email to ${to}`);
    return;
  }

  const appUrl   = process.env.APP_URL || 'http://localhost:3000';
  const clipsUrl = `${appUrl}/clips/${jobId}`;

  const transporter = createTransport();

  await transporter.sendMail({
    from:    `"Auto Clipper" <${process.env.SMTP_USER}>`,
    to,
    subject: `✂️ Your clips are ready — ${jobTitle || 'Video'}`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body style="margin:0;padding:0;background:#09090b;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#09090b;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#18181b;border-radius:16px;overflow:hidden;border:1px solid #27272a;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#7c3aed,#4f46e5);padding:32px;text-align:center;">
              <div style="font-size:32px;margin-bottom:8px;">✂️</div>
              <h1 style="margin:0;color:#fff;font-size:22px;font-weight:700;">Your clips are ready!</h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px;">
              <p style="color:#a1a1aa;margin:0 0 24px;font-size:15px;line-height:1.6;">
                Auto Clipper has finished processing <strong style="color:#e4e4e7;">${jobTitle || 'your video'}</strong>
                and generated <strong style="color:#a78bfa;">${clipCount} clip${clipCount !== 1 ? 's' : ''}</strong> ready to download.
              </p>

              <!-- CTA Button -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding:8px 0 24px;">
                    <a href="${clipsUrl}"
                       style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;
                              padding:14px 32px;border-radius:8px;font-weight:700;font-size:15px;">
                      View &amp; Download Clips →
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Details -->
              <table width="100%" cellpadding="12" cellspacing="0"
                     style="background:#09090b;border-radius:8px;border:1px solid #27272a;">
                <tr>
                  <td style="color:#71717a;font-size:13px;border-bottom:1px solid #27272a;">
                    <span style="color:#a1a1aa;">Video</span><br>
                    <span style="color:#e4e4e7;">${jobTitle || 'Untitled'}</span>
                  </td>
                </tr>
                <tr>
                  <td style="color:#71717a;font-size:13px;">
                    <span style="color:#a1a1aa;">Clips generated</span><br>
                    <span style="color:#a78bfa;font-weight:700;">${clipCount} clip${clipCount !== 1 ? 's' : ''}</span>
                  </td>
                </tr>
              </table>

              <p style="color:#52525b;font-size:12px;margin:24px 0 0;text-align:center;">
                Or copy this link:<br>
                <a href="${clipsUrl}" style="color:#7c3aed;">${clipsUrl}</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px;border-top:1px solid #27272a;text-align:center;">
              <p style="color:#3f3f46;font-size:12px;margin:0;">Auto Clipper · You're receiving this because you submitted a video for processing.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `,
    text: `Your clips are ready!\n\n${jobTitle || 'Your video'} has been processed — ${clipCount} clip(s) generated.\n\nView and download: ${clipsUrl}`,
  });

  console.log(`[mailer] ✅ Clips ready email sent to ${to}`);
}