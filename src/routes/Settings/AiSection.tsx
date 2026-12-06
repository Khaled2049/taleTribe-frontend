import React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMcpAccess } from "@/hooks/useMcpAccess";
import AiSettings from "./AiSettings";
import { SettingsPanel, StatusDot } from "./SettingsPanel";

const McpAccessCard: React.FC<{ userId: string | undefined }> = ({
  userId,
}) => {
  const { status, loading, requesting, error, request } = useMcpAccess(userId);

  const meta = loading ? (
    <Loader2 className="h-3.5 w-3.5 animate-spin text-ns-ink-muted" />
  ) : status === "granted" ? (
    <StatusDot tone="ok">Enabled</StatusDot>
  ) : status === "requested" ? (
    <StatusDot tone="warn">Pending</StatusDot>
  ) : (
    <Button
      variant="outline"
      size="sm"
      disabled={requesting}
      onClick={() => request()}
      className="rounded-full bg-transparent shadow-none"
    >
      {requesting ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        "Request access"
      )}
    </Button>
  );

  return (
    <SettingsPanel
      title="Claude connector"
      description={
        status === "granted"
          ? "Add TheTaleTribe in Claude to read and draft your stories."
          : status === "revoked"
            ? "Access was turned off. You can request it again."
            : "Let Claude read your stories. Limited beta."
      }
      meta={meta}
    >
      {error && (
        <p role="alert" className="font-ui text-xs text-ns-destructive">
          {error}
        </p>
      )}
    </SettingsPanel>
  );
};

const AiSection = () => {
  const { user } = useAuthContext();
  return (
    <>
      <AiSettings />
      <McpAccessCard userId={user?.uid} />
    </>
  );
};

export default AiSection;
