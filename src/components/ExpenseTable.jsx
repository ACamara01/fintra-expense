import { Link } from "react-router-dom";
import StatusBadge from "./StatusBadge";
import { formatDate, formatMoney } from "../utils";

// A list of expenses. On a phone each row turns into a small card (see App.css).
// showPerson adds a "Spent by" column, used on screens where people see others' expenses.
export default function ExpenseTable({ expenses, currency, showPerson = false }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            {showPerson && <th>Spent by</th>}
            <th className="num">Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {expenses.map((e) => (
            <tr key={e.id}>
              <td data-label="Date">{formatDate(e.date)}</td>
              <td data-label="Description">
                <Link to={`/expenses/${e.id}`} className="row-link">{e.description}</Link>
                <span className="sub">{e.category}</span>
              </td>
              {showPerson && <td data-label="Spent by">{e.spent_by}</td>}
              <td data-label="Amount" className="num">{formatMoney(e.amount, currency)}</td>
              <td data-label="Status"><StatusBadge status={e.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
