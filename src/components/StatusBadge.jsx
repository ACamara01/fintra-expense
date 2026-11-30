const LABELS = { pending: "Pending", approved: "Approved", rejected: "Rejected", paid: "Paid" };

export default function StatusBadge({ status }) {
  return <span className={"badge badge-" + status}>{LABELS[status]}</span>;
}
