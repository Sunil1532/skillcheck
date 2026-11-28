import { useState } from 'react';
import { copyText } from '../api.js';

// A button that copies a value without ever showing it on screen.
// The label changes to confirm the copy, then resets.
export default function CopyButton({ value, label = 'Copy', copiedLabel = 'Copied', className = 'btn' }) {
  const [copied, setCopied] = useState(false);

  async function handleClick() {
    if (await copyText(value)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <button type="button" className={className} onClick={handleClick} disabled={!value}>
      {copied ? `✓ ${copiedLabel}` : label}
    </button>
  );
}
