import { Link } from "react-router-dom";

export default function NotFound({ title = "Page not found", message = "This page does not exist, or the link is wrong." }) {
  return (
    <div className="card empty">
      <h1>{title}</h1>
      <p className="muted">{message}</p>
      <Link to="/" className="btn btn-primary">Back to dashboard</Link>
    </div>
  );
}
