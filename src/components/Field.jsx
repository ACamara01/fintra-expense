// One form field: a label plus an input. Use as="select" for a dropdown.
export default function Field({ label, id, hint, as: Tag = "input", children, ...props }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Tag id={id} {...props}>{children}</Tag>
      {hint && <small className="hint">{hint}</small>}
    </div>
  );
}
