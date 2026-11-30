import { useState } from "react";
import * as api from "../api";
import { useAuth } from "../AuthContext";
import { isReviewer } from "../utils";
import RejectDialog from "./RejectDialog";

// The right buttons for an expense: Approve and Reject while pending, Mark as paid once approved.
// Used on the Approvals screen and on the expense detail screen.
export default function ReviewButtons({ expense, onChanged, onError }) {
  const { user, membership } = useAuth();
  const [rejecting, setRejecting] = useState(false);
  const role = membership.role;

  if (!isReviewer(role)) return null;

  async function run(action) {
    onError("");
    try {
      await action();
      await onChanged();
    } catch (err) {
      onError(err.message);
    }
  }

  if (expense.status === "pending") {
    // Manager and finance can't review what they added themselves. The owner can.
    if (expense.user_id === user.id && role !== "owner") {
      return <p className="muted small">You added this, so the owner needs to review it.</p>;
    }
    return (
      <>
        <button type="button" className="btn btn-primary btn-sm"
          onClick={() => run(() => api.reviewExpense(user, expense.id, "approved"))}>Approve</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRejecting(true)}>Reject</button>
        <RejectDialog
          open={rejecting}
          onClose={() => setRejecting(false)}
          onConfirm={(reason) => {
            setRejecting(false);
            run(() => api.reviewExpense(user, expense.id, "rejected", reason));
          }}
        />
      </>
    );
  }

  if (expense.status === "approved") {
    return (
      <button type="button" className="btn btn-primary btn-sm"
        onClick={() => run(() => api.markPaid(user, expense.id))}>Mark as paid</button>
    );
  }

  return null;
}
