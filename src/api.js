// api.js (Supabase version)
// ALL data goes through this file. The screens call these functions and never touch Supabase directly.
// The business rules (5 members, who can approve, and so on) are enforced by the database itself,
// see supabase/schema.sql. The checks here only give friendlier messages.

import { supabase } from "./supabaseClient";

export const MAX_MEMBERS = 5;

// Turns the result of a Supabase call into its data, or throws an error with a readable message
function check({ data, error }) {
  if (error) {
    if (error.code === "42501") throw new Error("You do not have permission to do that.");
    throw new Error(error.message);
  }
  return data;
}

// The database sends amounts as exact decimals. The screens want plain numbers.
const fix = (expense) => ({ ...expense, amount: Number(expense.amount) });

// ---------- Account ----------

export async function signUp({ name, email, password }) {
  if (password.length < 8) throw new Error("Password must be at least 8 characters.");
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { name: name.trim() } }, // the database copies this into the profile
  });
  if (error) throw new Error(error.message);
  // When email confirmation is on, there is no session until the person clicks the link in their email
  return { needsConfirmation: !data.session };
}

export async function signIn({ email, password }) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    const message = error.message.toLowerCase();
    if (message === "invalid login credentials") throw new Error("Wrong email or password.");
    if (message.includes("not confirmed")) {
      throw new Error("Please confirm your email first. Open the link we sent to your inbox, then sign in.");
    }
    throw new Error(error.message);
  }
}

export async function signOut() {
  await supabase.auth.signOut();
}

// Returns { id, name, email } for the signed-in person, or null
export async function getSession() {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, name, email")
    .eq("id", session.user.id)
    .maybeSingle();
  return profile || { id: session.user.id, name: session.user.email, email: session.user.email };
}

export async function updateProfile(user, { name }) {
  check(await supabase.from("profiles").update({ name: name.trim() }).eq("id", user.id));
}

export async function changePassword(user, { current, next }) {
  if (next.length < 8) throw new Error("New password must be at least 8 characters.");
  // Signing in again proves the current password is right
  const { error: wrong } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (wrong) throw new Error("Your current password is not correct.");
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw new Error(error.message);
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: window.location.origin + "/reset",
  });
  if (error) throw new Error(error.message);
}

export async function setNewPassword(next) {
  if (next.length < 8) throw new Error("Password must be at least 8 characters.");
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    throw new Error(
      error.message.toLowerCase().includes("session")
        ? "This reset link has expired. Please ask for a new one."
        : error.message
    );
  }
}

// ---------- Business ----------

// Returns { role, business } for this person, or null if they have no business yet
export async function getMembership(userId) {
  const { data: m, error } = await supabase
    .from("memberships")
    .select("role, business:businesses(id, name, currency, categories)")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!m) return null;
  // Only the owner is allowed to read the invite code
  const invite_code = m.role === "owner" ? check(await supabase.rpc("get_invite_code")) : null;
  return { role: m.role, business: { ...m.business, invite_code } };
}

export async function createBusiness(user, { name, currency }) {
  check(await supabase.rpc("create_business", { p_name: name, p_currency: currency }));
}

// The code must have been created for this person's email, and must not be expired
export async function joinBusiness(user, code) {
  check(await supabase.rpc("join_business", { p_code: code }));
}

// ---------- Expenses ----------

// Receipt photos live in their own table, so the expense lists stay light
export async function getReceipt(id) {
  const row = check(await supabase.from("expense_receipts").select("image").eq("expense_id", id).maybeSingle());
  return row ? row.image : "";
}

// An empty image removes the receipt
async function saveReceipt(id, image) {
  if (!image) check(await supabase.from("expense_receipts").delete().eq("expense_id", id));
  else check(await supabase.from("expense_receipts").upsert({ expense_id: id, image }));
}

export async function addExpense(user, data) {
  const amount = Number(data.amount);
  if (!(amount > 0)) throw new Error("Enter an amount greater than zero.");
  // Who added it, the business and the status are filled in by the database
  const row = check(
    await supabase
      .from("expenses")
      .insert({
        amount,
        category: data.category,
        date: data.date,
        spent_by: data.spent_by,
        description: data.description.trim(),
        receipt_name: data.receipt_name || "",
      })
      .select()
      .single()
  );
  if (data.receipt_data) {
    try {
      await saveReceipt(row.id, data.receipt_data);
    } catch {
      throw new Error("The expense was saved, but the receipt photo could not be uploaded. Open it from My expenses and edit it to try again.");
    }
  }
  return fix(row);
}

export async function getMyExpenses(user) {
  const rows = check(
    await supabase.from("expenses").select("*").eq("user_id", user.id).order("created_at", { ascending: false })
  );
  return rows.map(fix);
}

// The database only returns the whole business to the owner, manager and finance
export async function getAllExpenses() {
  const rows = check(await supabase.from("expenses").select("*").order("created_at", { ascending: false }));
  return rows.map(fix);
}

export async function getExpense(user, id) {
  const row = check(await supabase.from("expenses").select("*").eq("id", id).maybeSingle());
  if (!row) throw new Error("Expense not found.");
  return fix(row);
}

// Staff can change or delete their own expense only while it is still pending
export async function updateExpense(user, id, data) {
  const rows = check(
    await supabase
      .from("expenses")
      .update({
        amount: Number(data.amount),
        category: data.category,
        date: data.date,
        spent_by: data.spent_by,
        description: data.description.trim(),
        receipt_name: data.receipt_name || "",
      })
      .eq("id", id)
      .select()
  );
  if (rows.length === 0) throw new Error("This expense was already reviewed, so it can't be changed.");
  // undefined means the photo was not touched, so leave it as it is
  if (data.receipt_data !== undefined) await saveReceipt(id, data.receipt_data);
  return fix(rows[0]);
}

export async function deleteExpense(user, id) {
  const rows = check(await supabase.from("expenses").delete().eq("id", id).select("id"));
  if (rows.length === 0) throw new Error("This expense was already reviewed, so it can't be deleted.");
}

// decision is "approved" or "rejected". A rejection needs a reason.
export async function reviewExpense(user, id, decision, reason = "") {
  return fix(check(await supabase.rpc("review_expense", { p_id: id, p_decision: decision, p_reason: reason })));
}

export async function markPaid(user, id) {
  return fix(check(await supabase.rpc("mark_paid", { p_id: id })));
}

// ---------- Team (owner only) ----------

export async function getMembers() {
  return check(await supabase.rpc("get_members"));
}

export async function changeRole(user, userId, role) {
  check(await supabase.rpc("change_member_role", { p_user: userId, p_role: role }));
}

// Removing a member keeps their past expenses, so finance records stay complete
export async function removeMember(user, userId) {
  check(await supabase.rpc("remove_member", { p_user: userId }));
}

// Owner creates a code that only works for this email, for 24 hours
export async function createMemberInvite(email, role) {
  return check(await supabase.rpc("create_member_invite", { p_email: email, p_role: role }));
}

export async function getMemberInvites() {
  return check(await supabase.rpc("get_member_invites"));
}

export async function cancelMemberInvite(id) {
  check(await supabase.rpc("cancel_member_invite", { p_id: id }));
}

// Asks the server (/api/send-invite) to email the member their code and sign-up link.
// It runs on Vercel, so it does not work under plain "npm run dev".
export async function sendMemberInvite(inviteId) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/send-invite", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify({ inviteId }),
  });
  const result = await res.json().catch(() => ({}));
  // if (!res.ok) throw new Error(result.error || "Could not send the email.");
  if (!res.ok) throw new Error(result.error || `Could not send the email (error ${res.status}).`);
}

// No longer used by the Team page (codes are now per email). Kept for now.
export async function regenerateInviteCode() {
  return check(await supabase.rpc("regenerate_invite_code"));
}

// ---------- Business settings (owner only) ----------

export async function updateBusiness(user, { name, currency }) {
  const { business } = await getMembership(user.id);
  check(await supabase.from("businesses").update({ name: name.trim(), currency }).eq("id", business.id));
}

export async function addCategory(user, name) {
  name = name.trim();
  if (!name) throw new Error("Enter a category name.");
  const { business } = await getMembership(user.id);
  if (business.categories.some((c) => c.toLowerCase() === name.toLowerCase())) {
    throw new Error("That category already exists.");
  }
  check(await supabase.from("businesses").update({ categories: [...business.categories, name] }).eq("id", business.id));
}

export async function removeCategory(user, name) {
  const { business } = await getMembership(user.id);
  if (business.categories.length <= 1) throw new Error("Keep at least one category.");
  check(
    await supabase.from("businesses").update({ categories: business.categories.filter((c) => c !== name) }).eq("id", business.id)
  );
}

// // api.js (Supabase version)
// // ALL data goes through this file. The screens call these functions and never touch Supabase directly.
// // The business rules (5 members, who can approve, and so on) are enforced by the database itself,
// // see supabase/schema.sql. The checks here only give friendlier messages.

// import { supabase } from "./supabaseClient";

// export const MAX_MEMBERS = 5;

// // Turns the result of a Supabase call into its data, or throws an error with a readable message
// function check({ data, error }) {
//   if (error) {
//     if (error.code === "42501") throw new Error("You do not have permission to do that.");
//     throw new Error(error.message);
//   }
//   return data;
// }

// // The database sends amounts as exact decimals. The screens want plain numbers.
// const fix = (expense) => ({ ...expense, amount: Number(expense.amount) });

// // ---------- Account ----------

// export async function signUp({ name, email, password }) {
//   if (password.length < 8) throw new Error("Password must be at least 8 characters.");
//   const { data, error } = await supabase.auth.signUp({
//     email: email.trim(),
//     password,
//     options: { data: { name: name.trim() } }, // the database copies this into the profile
//   });
//   if (error) throw new Error(error.message);
//   // When email confirmation is on, there is no session until the person clicks the link in their email
//   return { needsConfirmation: !data.session };
// }

// // export async function signIn({ email, password }) {
// //   const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
// //   if (error) {
// //     throw new Error(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
// //   }
// // }
// export async function signIn({ email, password }) {
//   const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
//   if (error) {
//     const message = error.message.toLowerCase();
//     if (message === "invalid login credentials") throw new Error("Wrong email or password.");
//     if (message.includes("not confirmed")) {
//       throw new Error("Please confirm your email first. Open the link we sent to your inbox, then sign in.");
//     }
//     throw new Error(error.message);
//   }
// }

// export async function signOut() {
//   await supabase.auth.signOut();
// }

// // Returns { id, name, email } for the signed-in person, or null
// export async function getSession() {
//   const { data } = await supabase.auth.getSession();
//   const session = data.session;
//   if (!session) return null;
//   const { data: profile } = await supabase
//     .from("profiles")
//     .select("id, name, email")
//     .eq("id", session.user.id)
//     .maybeSingle();
//   return profile || { id: session.user.id, name: session.user.email, email: session.user.email };
// }

// export async function updateProfile(user, { name }) {
//   check(await supabase.from("profiles").update({ name: name.trim() }).eq("id", user.id));
// }

// export async function changePassword(user, { current, next }) {
//   if (next.length < 8) throw new Error("New password must be at least 8 characters.");
//   // Signing in again proves the current password is right
//   const { error: wrong } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
//   if (wrong) throw new Error("Your current password is not correct.");
//   const { error } = await supabase.auth.updateUser({ password: next });
//   if (error) throw new Error(error.message);
// }

// export async function sendPasswordReset(email) {
//   const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
//     redirectTo: window.location.origin + "/reset",
//   });
//   if (error) throw new Error(error.message);
// }

// export async function setNewPassword(next) {
//   if (next.length < 8) throw new Error("Password must be at least 8 characters.");
//   const { error } = await supabase.auth.updateUser({ password: next });
//   if (error) {
//     throw new Error(
//       error.message.toLowerCase().includes("session")
//         ? "This reset link has expired. Please ask for a new one."
//         : error.message
//     );
//   }
// }

// // ---------- Business ----------

// // Returns { role, business } for this person, or null if they have no business yet
// export async function getMembership(userId) {
//   const { data: m, error } = await supabase
//     .from("memberships")
//     .select("role, business:businesses(id, name, currency, categories)")
//     .eq("user_id", userId)
//     .maybeSingle();
//   if (error) throw new Error(error.message);
//   if (!m) return null;
//   // Only the owner is allowed to read the invite code
//   const invite_code = m.role === "owner" ? check(await supabase.rpc("get_invite_code")) : null;
//   return { role: m.role, business: { ...m.business, invite_code } };
// }

// export async function createBusiness(user, { name, currency }) {
//   check(await supabase.rpc("create_business", { p_name: name, p_currency: currency }));
// }

// export async function joinBusiness(user, code) {
//   check(await supabase.rpc("join_business", { p_code: code }));
// }

// // ---------- Expenses ----------

// // Receipt photos live in their own table, so the expense lists stay light
// export async function getReceipt(id) {
//   const row = check(await supabase.from("expense_receipts").select("image").eq("expense_id", id).maybeSingle());
//   return row ? row.image : "";
// }

// // An empty image removes the receipt
// async function saveReceipt(id, image) {
//   if (!image) check(await supabase.from("expense_receipts").delete().eq("expense_id", id));
//   else check(await supabase.from("expense_receipts").upsert({ expense_id: id, image }));
// }

// export async function addExpense(user, data) {
//   const amount = Number(data.amount);
//   if (!(amount > 0)) throw new Error("Enter an amount greater than zero.");
//   // Who added it, the business and the status are filled in by the database
//   const row = check(
//     await supabase
//       .from("expenses")
//       .insert({
//         amount,
//         category: data.category,
//         date: data.date,
//         spent_by: data.spent_by,
//         description: data.description.trim(),
//         receipt_name: data.receipt_name || "",
//       })
//       .select()
//       .single()
//   );
//   if (data.receipt_data) {
//     try {
//       await saveReceipt(row.id, data.receipt_data);
//     } catch {
//       throw new Error("The expense was saved, but the receipt photo could not be uploaded. Open it from My expenses and edit it to try again.");
//     }
//   }
//   return fix(row);
// }

// export async function getMyExpenses(user) {
//   const rows = check(
//     await supabase.from("expenses").select("*").eq("user_id", user.id).order("created_at", { ascending: false })
//   );
//   return rows.map(fix);
// }

// // The database only returns the whole business to the owner, manager and finance
// export async function getAllExpenses() {
//   const rows = check(await supabase.from("expenses").select("*").order("created_at", { ascending: false }));
//   return rows.map(fix);
// }

// export async function getExpense(user, id) {
//   const row = check(await supabase.from("expenses").select("*").eq("id", id).maybeSingle());
//   if (!row) throw new Error("Expense not found.");
//   return fix(row);
// }

// // Staff can change or delete their own expense only while it is still pending
// export async function updateExpense(user, id, data) {
//   const rows = check(
//     await supabase
//       .from("expenses")
//       .update({
//         amount: Number(data.amount),
//         category: data.category,
//         date: data.date,
//         spent_by: data.spent_by,
//         description: data.description.trim(),
//         receipt_name: data.receipt_name || "",
//       })
//       .eq("id", id)
//       .select()
//   );
//   if (rows.length === 0) throw new Error("This expense was already reviewed, so it can't be changed.");
//   // undefined means the photo was not touched, so leave it as it is
//   if (data.receipt_data !== undefined) await saveReceipt(id, data.receipt_data);
//   return fix(rows[0]);
// }

// export async function deleteExpense(user, id) {
//   const rows = check(await supabase.from("expenses").delete().eq("id", id).select("id"));
//   if (rows.length === 0) throw new Error("This expense was already reviewed, so it can't be deleted.");
// }

// // decision is "approved" or "rejected". A rejection needs a reason.
// export async function reviewExpense(user, id, decision, reason = "") {
//   return fix(check(await supabase.rpc("review_expense", { p_id: id, p_decision: decision, p_reason: reason })));
// }

// export async function markPaid(user, id) {
//   return fix(check(await supabase.rpc("mark_paid", { p_id: id })));
// }
// // ---------- Expenses ----------

// // export async function addExpense(user, data) {
// //   const amount = Number(data.amount);
// //   if (!(amount > 0)) throw new Error("Enter an amount greater than zero.");
// //   // Who added it, the business and the status are filled in by the database
// //   const row = check(
// //     await supabase
// //       .from("expenses")
// //       .insert({
// //         amount,
// //         category: data.category,
// //         date: data.date,
// //         spent_by: data.spent_by,
// //         description: data.description.trim(),
// //         receipt_name: data.receipt_name || "",
// //       })
// //       .select()
// //       .single()
// //   );
// //   return fix(row);
// // }

// // export async function getMyExpenses(user) {
// //   const rows = check(
// //     await supabase.from("expenses").select("*").eq("user_id", user.id).order("created_at", { ascending: false })
// //   );
// //   return rows.map(fix);
// // }

// // // The database only returns the whole business to the owner, manager and finance
// // export async function getAllExpenses() {
// //   const rows = check(await supabase.from("expenses").select("*").order("created_at", { ascending: false }));
// //   return rows.map(fix);
// // }

// // export async function getExpense(user, id) {
// //   const row = check(await supabase.from("expenses").select("*").eq("id", id).maybeSingle());
// //   if (!row) throw new Error("Expense not found.");
// //   return fix(row);
// // }

// // // Staff can change or delete their own expense only while it is still pending
// // export async function updateExpense(user, id, data) {
// //   const rows = check(
// //     await supabase
// //       .from("expenses")
// //       .update({
// //         amount: Number(data.amount),
// //         category: data.category,
// //         date: data.date,
// //         spent_by: data.spent_by,
// //         description: data.description.trim(),
// //         receipt_name: data.receipt_name || "",
// //       })
// //       .eq("id", id)
// //       .select()
// //   );
// //   if (rows.length === 0) throw new Error("This expense was already reviewed, so it can't be changed.");
// //   return fix(rows[0]);
// // }

// // export async function deleteExpense(user, id) {
// //   const rows = check(await supabase.from("expenses").delete().eq("id", id).select("id"));
// //   if (rows.length === 0) throw new Error("This expense was already reviewed, so it can't be deleted.");
// // }

// // // decision is "approved" or "rejected". A rejection needs a reason.
// // export async function reviewExpense(user, id, decision, reason = "") {
// //   return fix(check(await supabase.rpc("review_expense", { p_id: id, p_decision: decision, p_reason: reason })));
// // }

// // export async function markPaid(user, id) {
// //   return fix(check(await supabase.rpc("mark_paid", { p_id: id })));
// // }

// // ---------- Team (owner only) ----------
// // Owner creates a code that only works for this email, for 24 hours
// export async function createMemberInvite(email, role) {
//   return check(await supabase.rpc("create_member_invite", { p_email: email, p_role: role }));
// }

// export async function getMemberInvites() {
//   return check(await supabase.rpc("get_member_invites"));
// }

// export async function cancelMemberInvite(id) {
//   check(await supabase.rpc("cancel_member_invite", { p_id: id }));
// }

// export async function getMembers() {
//   return check(await supabase.rpc("get_members"));
// }

// export async function changeRole(user, userId, role) {
//   check(await supabase.rpc("change_member_role", { p_user: userId, p_role: role }));
// }

// // Removing a member keeps their past expenses, so finance records stay complete
// export async function removeMember(user, userId) {
//   check(await supabase.rpc("remove_member", { p_user: userId }));
// }

// export async function regenerateInviteCode() {
//   return check(await supabase.rpc("regenerate_invite_code"));
// }

// // ---------- Business settings (owner only) ----------

// export async function updateBusiness(user, { name, currency }) {
//   const { business } = await getMembership(user.id);
//   check(await supabase.from("businesses").update({ name: name.trim(), currency }).eq("id", business.id));
// }

// export async function addCategory(user, name) {
//   name = name.trim();
//   if (!name) throw new Error("Enter a category name.");
//   const { business } = await getMembership(user.id);
//   if (business.categories.some((c) => c.toLowerCase() === name.toLowerCase())) {
//     throw new Error("That category already exists.");
//   }
//   check(await supabase.from("businesses").update({ categories: [...business.categories, name] }).eq("id", business.id));
// }

// export async function removeCategory(user, name) {
//   const { business } = await getMembership(user.id);
//   if (business.categories.length <= 1) throw new Error("Keep at least one category.");
//   check(
//     await supabase.from("businesses").update({ categories: business.categories.filter((c) => c !== name) }).eq("id", business.id)
//   );
// }

