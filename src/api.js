// api.js
// ALL data goes through this file. Screens never touch data any other way.
// For now it uses a fake database saved in the browser (localStorage), so your
// data survives a refresh. Later we replace the inside of these functions with
// Supabase calls and the screens will not need to change.
//
// The business rules (5 members, who can approve, etc.) are checked here.
// In the real version the database enforces the same rules.

const KEY = "expense-ai-demo-db";
export const MAX_MEMBERS = 5;
export const DEFAULT_CATEGORIES = [
  "Transport", "Office supplies", "Meals", "Utilities", "Rent", "Salaries", "Other",
];

const emptyDb = () => ({ users: [], businesses: [], memberships: [], expenses: [], session: null });

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || emptyDb();
  } catch {
    return emptyDb();
  }
}

let db = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const newId = () => crypto.randomUUID();
const fail = (message) => { throw new Error(message); };
const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email }); // never expose the password

// ---------- Permission helpers ----------
function membershipOf(user) {
  return db.memberships.find((m) => m.user_id === user.id) || fail("You are not part of a business yet.");
}
function reviewerOf(user) {
  const m = membershipOf(user);
  if (!["owner", "manager", "finance"].includes(m.role)) fail("Only the owner, manager or finance can do this.");
  return m;
}
function ownerOf(user) {
  const m = membershipOf(user);
  if (m.role !== "owner") fail("Only the owner can do this.");
  return m;
}
function findExpense(m, id) {
  return db.expenses.find((e) => e.id === id && e.business_id === m.business_id) || fail("Expense not found.");
}

// ---------- Account ----------
export async function signUp({ name, email, password }) {
  email = email.trim().toLowerCase();
  if (password.length < 8) fail("Password must be at least 8 characters.");
  if (db.users.some((u) => u.email === email)) fail("An account with this email already exists.");
  const user = { id: newId(), name: name.trim(), email, password };
  db.users.push(user);
  db.session = user.id;
  save();
  return publicUser(user);
}

export async function signIn({ email, password }) {
  const user = db.users.find((u) => u.email === email.trim().toLowerCase() && u.password === password);
  if (!user) fail("Wrong email or password.");
  db.session = user.id;
  save();
  return publicUser(user);
}

export async function signOut() {
  db.session = null;
  save();
}

export async function getSession() {
  const user = db.users.find((u) => u.id === db.session);
  return user ? publicUser(user) : null;
}

export async function updateProfile(user, { name }) {
  const record = db.users.find((u) => u.id === user.id);
  record.name = name.trim();
  save();
  return publicUser(record);
}

export async function changePassword(user, { current, next }) {
  const record = db.users.find((u) => u.id === user.id);
  if (record.password !== current) fail("Your current password is not correct.");
  if (next.length < 8) fail("New password must be at least 8 characters.");
  record.password = next;
  save();
}

// ---------- Business ----------
function makeInviteCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0, O, 1, I so codes are easy to read out
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

// Returns { role, business } for this user, or null if they have no business yet
export async function getMembership(userId) {
  const m = db.memberships.find((x) => x.user_id === userId);
  if (!m) return null;
  return { role: m.role, business: db.businesses.find((b) => b.id === m.business_id) };
}

export async function createBusiness(user, { name, currency }) {
  if (db.memberships.some((m) => m.user_id === user.id)) fail("You already belong to a business.");
  const business = {
    id: newId(),
    name: name.trim(),
    currency,
    invite_code: makeInviteCode(),
    categories: [...DEFAULT_CATEGORIES],
  };
  db.businesses.push(business);
  db.memberships.push({ user_id: user.id, business_id: business.id, role: "owner" });
  save();
}

export async function joinBusiness(user, code) {
  if (db.memberships.some((m) => m.user_id === user.id)) fail("You already belong to a business.");
  const business = db.businesses.find((b) => b.invite_code === code.trim().toUpperCase());
  if (!business) fail("That invite code was not found. Check it with your business owner.");
  const count = db.memberships.filter((m) => m.business_id === business.id).length;
  if (count >= MAX_MEMBERS) fail(`This business has reached its limit of ${MAX_MEMBERS} members.`);
  db.memberships.push({ user_id: user.id, business_id: business.id, role: "staff" });
  save();
}

// ---------- Expenses ----------
export async function addExpense(user, data) {
  const m = membershipOf(user);
  const amount = Number(data.amount);
  if (!(amount > 0)) fail("Enter an amount greater than zero.");
  const expense = {
    id: newId(),
    business_id: m.business_id,
    user_id: user.id,
    submitted_by: user.name,
    spent_by: data.spent_by,
    amount,
    category: data.category,
    date: data.date,
    description: data.description.trim(),
    receipt_name: data.receipt_name || "",
    status: "pending", // pending | approved | rejected | paid
    created_at: new Date().toISOString(),
    reviewed_by: null,
    reviewed_at: null,
    reject_reason: null,
    paid_by: null,
    paid_at: null,
  };
  db.expenses.unshift(expense);
  save();
  return expense;
}

export async function getMyExpenses(user) {
  const m = membershipOf(user);
  return db.expenses.filter((e) => e.business_id === m.business_id && e.user_id === user.id);
}

export async function getAllExpenses(user) {
  const m = reviewerOf(user);
  return db.expenses.filter((e) => e.business_id === m.business_id);
}

export async function getExpense(user, id) {
  const m = membershipOf(user);
  const e = findExpense(m, id);
  if (m.role === "staff" && e.user_id !== user.id) fail("You can only see your own expenses.");
  return e;
}

// Staff can change or delete their own expense only while it is still pending
export async function updateExpense(user, id, data) {
  const e = findExpense(membershipOf(user), id);
  if (e.user_id !== user.id) fail("You can only change your own expenses.");
  if (e.status !== "pending") fail("This expense was already reviewed, so it can't be changed.");
  Object.assign(e, { ...data, amount: Number(data.amount), description: data.description.trim() });
  save();
  return e;
}

export async function deleteExpense(user, id) {
  const e = findExpense(membershipOf(user), id);
  if (e.user_id !== user.id) fail("You can only delete your own expenses.");
  if (e.status !== "pending") fail("This expense was already reviewed, so it can't be deleted.");
  db.expenses = db.expenses.filter((x) => x.id !== id);
  save();
}

// decision is "approved" or "rejected". A rejection needs a reason.
export async function reviewExpense(user, id, decision, reason = "") {
  const m = reviewerOf(user);
  const e = findExpense(m, id);
  if (e.status !== "pending") fail("This expense was already reviewed.");
  if (e.user_id === user.id && m.role !== "owner") fail("You can't review your own expense. Ask the owner.");
  if (decision === "rejected" && !reason.trim()) fail("Please give a reason for rejecting.");
  e.status = decision;
  e.reviewed_by = user.name;
  e.reviewed_at = new Date().toISOString();
  e.reject_reason = decision === "rejected" ? reason.trim() : null;
  save();
  return e;
}

export async function markPaid(user, id) {
  const m = reviewerOf(user);
  const e = findExpense(m, id);
  if (e.status !== "approved") fail("Only approved expenses can be marked as paid.");
  e.status = "paid";
  e.paid_by = user.name;
  e.paid_at = new Date().toISOString();
  save();
  return e;
}

// ---------- Team (owner only) ----------
export async function getMembers(user) {
  const m = ownerOf(user);
  return db.memberships
    .filter((x) => x.business_id === m.business_id)
    .map((x) => ({ ...publicUser(db.users.find((u) => u.id === x.user_id)), role: x.role }));
}

export async function changeRole(user, userId, role) {
  const m = ownerOf(user);
  if (userId === user.id) fail("You can't change your own role.");
  if (!["manager", "finance", "staff"].includes(role)) fail("Choose manager, finance or staff.");
  const target = db.memberships.find((x) => x.user_id === userId && x.business_id === m.business_id) || fail("Member not found.");
  target.role = role;
  save();
}

// Removing a member keeps their past expenses, so finance records stay complete
export async function removeMember(user, userId) {
  const m = ownerOf(user);
  if (userId === user.id) fail("You can't remove yourself.");
  db.memberships = db.memberships.filter((x) => !(x.user_id === userId && x.business_id === m.business_id));
  save();
}

export async function regenerateInviteCode(user) {
  const m = ownerOf(user);
  db.businesses.find((b) => b.id === m.business_id).invite_code = makeInviteCode();
  save();
}

// ---------- Business settings (owner only) ----------
export async function updateBusiness(user, { name, currency }) {
  const m = ownerOf(user);
  Object.assign(db.businesses.find((b) => b.id === m.business_id), { name: name.trim(), currency });
  save();
}

export async function addCategory(user, name) {
  const m = ownerOf(user);
  const business = db.businesses.find((b) => b.id === m.business_id);
  name = name.trim();
  if (!name) fail("Enter a category name.");
  if (business.categories.some((c) => c.toLowerCase() === name.toLowerCase())) fail("That category already exists.");
  business.categories.push(name);
  save();
}

export async function removeCategory(user, name) {
  const m = ownerOf(user);
  const business = db.businesses.find((b) => b.id === m.business_id);
  if (business.categories.length <= 1) fail("Keep at least one category.");
  business.categories = business.categories.filter((c) => c !== name);
  save();
}

// ---------- Demo tools ----------
export async function resetDemo() {
  db = emptyDb();
  save();
}
