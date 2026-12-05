import { createClient } from "@supabase/supabase-js";

// Stops names or emails from breaking the email's HTML
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ROLE_LABELS = { manager: "Manager", finance: "Finance", staff: "Staff" };

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    if (!token) return res.status(401).json({ error: "Please sign in again." });

    // Talk to Supabase AS the signed-in person, so your database rules still decide what they may see.
    // Only an owner can read the waiting codes, so anyone else is refused automatically.
    const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });

    const { data: invites, error } = await supabase.rpc("get_member_invites");
    if (error) return res.status(403).json({ error: "Only the owner can send invitations." });

    const invite = invites.find((i) => i.id === req.body.inviteId);
    if (!invite) return res.status(404).json({ error: "That code was not found or has expired." });

    const { data: business } = await supabase.from("businesses").select("name").single();

    const link = `https://${req.headers.host}/signup`;
    const role = ROLE_LABELS[invite.role] || invite.role;
    const expires = new Date(invite.expires_at).toUTCString();
    const subject = `Your invitation to ${business.name} on Fintra Expense`;

    const text =
      `You've been invited to join ${business.name} on Fintra Expense as ${role}.\n\n` +
      `1. Open ${link} and sign up using this email: ${invite.email}\n` +
      `2. Choose "Join a business" and enter this code: ${invite.code}\n\n` +
      `The code works only for ${invite.email} and expires on ${expires}.`;

    const html =
      `<p>You've been invited to join <strong>${esc(business.name)}</strong> on Fintra Expense as <strong>${esc(role)}</strong>.</p>` +
      `<ol><li>Open <a href="${link}">${link}</a> and sign up using this email: <strong>${esc(invite.email)}</strong></li>` +
      `<li>Choose "Join a business" and enter this code:</li></ol>` +
      `<p style="font-size:24px;letter-spacing:4px;font-weight:bold">${esc(invite.code)}</p>` +
      `<p style="color:#666">The code works only for ${esc(invite.email)} and expires on ${esc(expires)}.</p>`;

    const brevo = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: process.env.BREVO_SENDER_NAME || "Fintra Expense", email: process.env.BREVO_SENDER_EMAIL },
        to: [{ email: invite.email }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });

    if (!brevo.ok) {
      const detail = await brevo.json().catch(() => ({}));
      return res.status(502).json({ error: detail.message || "The email service refused the message." });
    }
    return res.json({ sent: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Something went wrong." });
  }
}