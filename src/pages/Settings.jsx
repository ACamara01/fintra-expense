import { useState } from "react";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import { CURRENCIES } from "../utils";

export default function Settings() {
  const { user, membership, refresh } = useAuth();
  const { business } = membership;

  const [name, setName] = useState(business.name);
  const [currency, setCurrency] = useState(business.currency);
  const [saved, setSaved] = useState("");

  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState("");

  async function saveBusiness(e) {
    e.preventDefault();
    await api.updateBusiness(user, { name, currency });
    await refresh();
    setSaved("Saved.");
  }

  // Runs a category change and shows the message if the rule says no
  async function changeCategories(action) {
    setError("");
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function addCategory(e) {
    e.preventDefault();
    await changeCategories(() => api.addCategory(user, newCategory));
    setNewCategory("");
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Business settings</h1>
          <p className="muted">Only the owner can change these.</p>
        </div>
      </header>

      <form className="card form-card" onSubmit={saveBusiness}>
        <h2>Business</h2>
        <Field label="Business name" id="name" value={name} onChange={(e) => { setName(e.target.value); setSaved(""); }} required />
        <Field as="select" label="Currency" id="currency" value={currency}
          hint="Changing the currency changes how amounts are shown. It does not convert them."
          onChange={(e) => { setCurrency(e.target.value); setSaved(""); }}>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </Field>
        <div className="form-actions">
          {saved && <span className="muted" role="status">{saved}</span>}
          <button type="submit" className="btn btn-primary">Save changes</button>
        </div>
      </form>

      <section className="card form-card">
        <h2>Expense categories</h2>
        <p className="muted">Removing a category does not change expenses that already use it.</p>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        <ul className="category-list">
          {business.categories.map((c) => (
            <li key={c}>
              <span>{c}</span>
              <button type="button" className="btn btn-danger btn-sm"
                aria-label={`Remove ${c}`} onClick={() => changeCategories(() => api.removeCategory(user, c))}>Remove</button>
            </li>
          ))}
        </ul>
        <form className="add-row" onSubmit={addCategory}>
          <Field label="New category" id="newCategory" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} required />
          <button type="submit" className="btn btn-secondary">Add category</button>
        </form>
      </section>
    </>
  );
}
