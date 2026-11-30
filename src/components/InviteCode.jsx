import { useState } from "react";

// Shows the business invite code with a Copy button. onRegenerate is optional (Team screen only).
export default function InviteCode({ code, onRegenerate }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* copying can be blocked by the browser; the code is still visible to type */
    }
  }

  return (
    <div className="invite">
      <strong className="code" aria-label={"Invite code " + code.split("").join(" ")}>{code}</strong>
      <div className="invite-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
          {copied ? "Copied" : "Copy code"}
        </button>
        {onRegenerate && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRegenerate}>New code</button>
        )}
      </div>
    </div>
  );
}
