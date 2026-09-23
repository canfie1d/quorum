import { useState } from "react";
import { agentAvatarUrl, initials } from "./format";

export function AgentAvatar({ seed, name }: { seed: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{initials(name)}</>;
  return (
    <img
      className="chair-avatar"
      src={agentAvatarUrl(seed)}
      alt=""
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
