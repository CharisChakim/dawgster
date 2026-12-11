/**
 * How the secrets are kept (0.8.19): locked, and how far the key that unlocks them is from them, which is what the
 * lock is worth. Said in plain words for people who are not technical; where the key is, and
 * what to do about it, is `nouride doctor`'s to say to whoever runs the server.
 */

import { ShieldCheck, ShieldAlert } from "lucide-react";
import type { SecretLock } from "@nouride/wire";

/** The sentence for each state, and whether it is one to act on. Pure. */
export function lockWords(lock: SecretLock): { text: string; warn: boolean } {
  if (!lock.encrypted) return { text: "Your secrets will be locked a few minutes after this update finishes.", warn: false };
  if (lock.key?.level === "install") {
    return { text: "Your secrets are saved locked. Whoever runs this server can move the key outside the installation folder so a copy of that folder cannot open them.", warn: true };
  }
  if (lock.key?.level === "data") {
    return { text: "Your secrets are saved locked. A copy of the data also contains the key that opens it. Whoever runs this server can keep the key separately.", warn: true };
  }
  return { text: "Your secrets are saved locked, and the key that opens them is kept apart from them.", warn: false };
}

export function LockNote({ lock, separateAgentUsers }: { lock: SecretLock | undefined; separateAgentUsers?: boolean | undefined }) {
  // A daemon before 0.8.19 does not say: nothing to tell.
  if (!lock) return null;
  const { text, warn } = lockWords(lock);
  const Icon = warn ? ShieldAlert : ShieldCheck;
  return (
    <div className="space-y-2 rounded-xl border border-base-300 px-4 py-3 text-sm">
      <p className={`flex items-start gap-2 ${warn ? "text-warning" : "text-base-content/75"}`}>
        <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{text}</span>
      </p>
      {separateAgentUsers === false || (separateAgentUsers === true && lock.key?.level !== "outside") ? (
        <p className="ps-6 text-base-content/75">
          {separateAgentUsers
            ? "Until the Vault key is kept outside the installation folder, agents receive credentials only for named commands."
            : "Agents share a system account on this server. The Vault only hands credentials to named commands. Use separate system users to isolate agents from each other."}
        </p>
      ) : null}
    </div>
  );
}
