import { useState } from "react";
import Dialog from "./Dialog";
import Field from "./Field";

// Asks for the reason when someone rejects an expense
export default function RejectDialog({ open, onClose, onConfirm }) {
  const [reason, setReason] = useState("");

  function submit(e) {
    e.preventDefault();
    onConfirm(reason);
    setReason("");
  }

  return (
    <Dialog open={open} title="Reject this expense" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="muted">Tell the person why, so they can fix it and send it again.</p>
        <Field as="textarea" rows={3} label="Reason" id="reason" value={reason}
          onChange={(e) => setReason(e.target.value)} required />
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-danger-solid">Reject expense</button>
        </div>
      </form>
    </Dialog>
  );
}
