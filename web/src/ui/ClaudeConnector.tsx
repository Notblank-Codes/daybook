import { useState } from 'react';
import { SUPABASE_URL, SYNC_CONFIGURED } from '../data/config';

/** Settings: how to use Daybook from Claude (a custom connector). */
export function ClaudeConnector() {
  const [copied, setCopied] = useState(false);
  if (!SYNC_CONFIGURED) return null;
  const url = `${SUPABASE_URL}/functions/v1/mcp`;
  return (
    <div className="signin">
      <p className="sub">
        Add to-dos, Buy items, plans and journal entries by chatting with Claude. In Claude, open Settings, then Connectors, then Add custom connector, and paste this address. Claude
        asks you to sign in to Daybook once.
      </p>
      <input readOnly value={url} aria-label="Connector address" onFocus={(e) => e.target.select()} />
      <button
        className="btn btn-quiet"
        onClick={async () => {
          await navigator.clipboard?.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? 'Copied' : 'Copy address'}
      </button>
    </div>
  );
}
