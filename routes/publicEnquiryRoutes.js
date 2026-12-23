const express = require("express");
const rateLimit = require("express-rate-limit");
const { sendEmail } = require("../services/emailService");

const router = express.Router();
const INBOX = "lynktodayinfo@gmail.com";

const enquiryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many enquiries from this connection. Please try again later."
    }
});

function clean(value, maxLength = 2000) {
    return String(value ?? "").trim().slice(0, maxLength);
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function field(label, value) {
    if (!value) return "";
    return `<tr><td style="padding:10px;border-bottom:1px solid #e2e8f0;color:#64748b;width:180px"><strong>${escapeHtml(label)}</strong></td><td style="padding:10px;border-bottom:1px solid #e2e8f0;color:#334155">${escapeHtml(value).replace(/\n/g, "<br>")}</td></tr>`;
}

router.post("/", enquiryLimiter, async (req, res) => {
    try {
        const body = req.body || {};

        // Honeypot: silently accept automated submissions without sending mail.
        if (clean(body.website, 200)) {
            return res.status(200).json({
                success: true,
                message: "Your enquiry has been received."
            });
        }

        const name = clean(body.name, 120);
        const email = clean(body.email, 254).toLowerCase();
        const phone = clean(body.phone, 40);
        const category = clean(body.category, 100);
        const message = clean(body.message, 5000);

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!name || !email || !category || !message) {
            return res.status(400).json({
                success: false,
                message: "Please complete your name, email, enquiry type and message."
            });
        }

        if (!emailPattern.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid email address."
            });
        }

        const details = {
            "Enquiry type": category,
            "Name": name,
            "Company": clean(body.company, 160),
            "Email": email,
            "Phone": phone,
            "Enquiring as": clean(body.enquirerType, 100),
            "Service": clean(body.service, 120),
            "Shipment type": clean(body.shipmentType, 80),
            "Mode": clean(body.mode, 80),
            "Origin / supplier location": clean(body.origin, 180),
            "Destination / target market": clean(body.destination, 180),
            "Product / cargo description": clean(body.cargoDescription, 1500),
            "Required quantity": clean(body.quantity, 180),
            "Weight / dimensions": clean(body.weightDimensions, 300),
            "Incoterms": clean(body.incoterms, 80),
            "Expected timeline": clean(body.readyDate, 100),
            "Additional details": clean(body.additionalDetails, 2500),
            "Message": message,
            "Submitted at": new Date().toISOString()
        };

        const text = Object.entries(details)
            .filter(([, value]) => value)
            .map(([label, value]) => `${label}: ${value}`)
            .join("\n");

        const rows = Object.entries(details)
            .map(([label, value]) => field(label, value))
            .join("");

        await sendEmail({
            to: INBOX,
            subject: `LynkToday trade enquiry: ${category.replace(/[\r\n]+/g, " ")} - ${name.replace(/[\r\n]+/g, " ")}`,
            text,
            html: `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f7fa;font-family:Arial,sans-serif;color:#334155"><div style="max-width:680px;margin:auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden"><div style="padding:22px 26px;background:#3B5B7A;color:#fff"><h2 style="margin:0">LynkToday</h2><p style="margin:7px 0 0;color:#eaf1f7">New trade and sourcing enquiry</p></div><div style="padding:24px"><table style="width:100%;border-collapse:collapse">${rows}</table><p style="margin:22px 0 0;color:#64748b;font-size:12px">Reply directly to this email to contact the enquirer.</p></div></div></body></html>`
        });

        return res.status(200).json({
            success: true,
            message: "Your enquiry has been sent. Our team will get back to you shortly."
        });
    } catch (error) {
        console.error("Public website enquiry email failed:", error?.message || error);
        return res.status(503).json({
            success: false,
            message: "We could not send your enquiry right now. Please try again shortly."
        });
    }
});

module.exports = router;
