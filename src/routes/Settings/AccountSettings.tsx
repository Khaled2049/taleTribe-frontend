import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAccount, useChainId } from "wagmi";
import { CheckCircle2, Copy, Loader2, Moon, Sun, Trash2 } from "lucide-react";
import { profileRepo } from "@novelsync/story-data-client";
import SidebarBalanceCard from "@/components/explore/SidebarBalanceCard";
import { Button } from "@/components/ui/button";
import { WalletConnectButton } from "@/components/web3/WalletConnectButton";
import { WEB3_ENABLED } from "@/config/featureFlags";
import { useAuthContext } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useOwnerStories } from "@/hooks/queries/ownerStories";
import { useStoryEarnings } from "@/hooks/queries/useStoryEarnings";
import { useEarnings } from "@/hooks/useEarnings";
import { useUserWalletAddress } from "@/hooks/useUserWalletAddress";
import { storyPath } from "@/lib/seoPaths";
import { Segmented, SettingsPanel, StatusDot } from "./SettingsPanel";

const TARGET_CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID || "31337");
const TARGET_CHAIN_NAME =
  TARGET_CHAIN_ID === 31337
    ? "Anvil"
    : TARGET_CHAIN_ID === 11155111
      ? "Sepolia"
      : TARGET_CHAIN_ID === 1
        ? "Ethereum"
        : `Chain ${TARGET_CHAIN_ID}`;

const AccountSettings: React.FC = () => {
  const { user } = useAuthContext();
  const { theme, toggleTheme } = useTheme();
  const { address } = useAccount();
  const chainId = useChainId();
  const {
    walletAddress: savedWalletAddress,
    setWalletAddress: setSavedWalletAddress,
  } = useUserWalletAddress(user?.uid);
  const { lifetimeEarnings, fetchLifetimeEarnings } = useEarnings();
  const { data: stories = [] } = useOwnerStories(user?.uid);
  const storyEarnings = useStoryEarnings(
    user?.uid,
    stories.map((story) => story.id),
  );

  // Live wallet state
  const [connectedAddress, setConnectedAddress] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setConnectedAddress(address || null);
  }, [address]);

  useEffect(() => {
    if (savedWalletAddress) fetchLifetimeEarnings(savedWalletAddress);
  }, [savedWalletAddress, fetchLifetimeEarnings]);

  const handleCopyAddress = async () => {
    if (!connectedAddress) return;
    try {
      await navigator.clipboard.writeText(connectedAddress);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — ignore */
    }
  };

  const handleSaveWallet = async () => {
    if (!user?.uid || !connectedAddress) return;
    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(false);
    setDeleteSuccess(false);
    try {
      await profileRepo.updateMe({ walletAddress: connectedAddress });
      setSavedWalletAddress(connectedAddress);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save wallet address.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteWallet = async () => {
    if (!user?.uid || !savedWalletAddress) return;
    setIsDeleting(true);
    setSaveError(null);
    setSaveSuccess(false);
    setDeleteSuccess(false);
    try {
      await profileRepo.updateMe({ walletAddress: "" });
      setSavedWalletAddress(null);
      setDeleteSuccess(true);
      setTimeout(() => setDeleteSuccess(false), 3000);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to remove wallet address.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const isWalletConnected = !!connectedAddress;
  const isCorrectNetwork = chainId === TARGET_CHAIN_ID;
  const addressSaved =
    savedWalletAddress &&
    connectedAddress?.toLowerCase() === savedWalletAddress.toLowerCase();

  const hasLifetimeEarnings =
    parseFloat(lifetimeEarnings.eth) > 0 ||
    parseFloat(lifetimeEarnings.usdc) > 0;

  const earningStories = stories.flatMap((story) => {
    const earnings = storyEarnings.data?.[story.id];
    return earnings &&
      (parseFloat(earnings.eth) > 0 || parseFloat(earnings.usdc) > 0)
      ? [{ ...story, earnings }]
      : [];
  });

  return (
    <>
      <SettingsPanel
        title="Appearance"
        meta={
          <Segmented
            label="Color theme"
            value={theme}
            options={[
              { value: "light", label: "Light", icon: Sun },
              { value: "dark", label: "Dark", icon: Moon },
            ]}
            onChange={(next) => {
              if (next !== theme) toggleTheme();
            }}
          />
        }
      />

      <SettingsPanel
        title="$TALE"
        description="Tokens for competition entry fees and prizes. They have no cash value. Claim 250 free each day."
      >
        <SidebarBalanceCard />
      </SettingsPanel>

      {WEB3_ENABLED && (
        <SettingsPanel
          title="Wallet"
          description="Readers can tip you in ETH or USDC. You keep 90%."
          meta={
            isWalletConnected ? (
              <StatusDot tone={isCorrectNetwork ? "ok" : "warn"}>
                {isCorrectNetwork
                  ? TARGET_CHAIN_NAME
                  : `Switch to ${TARGET_CHAIN_NAME}`}
              </StatusDot>
            ) : (
              <WalletConnectButton />
            )
          }
        >
          {isWalletConnected && (
            <>
              <div className="flex items-center gap-2 border-b border-ns-border pb-2">
                <code className="min-w-0 flex-1 truncate font-mono text-xs text-ns-ink">
                  {connectedAddress}
                </code>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="p-1 text-ns-ink-muted transition-colors hover:text-ns-ink"
                  aria-label="Copy wallet address"
                >
                  {copied ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-ns-success" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                {savedWalletAddress && (
                  <button
                    type="button"
                    onClick={handleDeleteWallet}
                    disabled={isDeleting}
                    className="p-1 text-ns-ink-muted transition-colors hover:text-ns-destructive disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label="Remove saved address"
                  >
                    {isDeleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>

              <div className="mt-3 flex min-h-8 flex-wrap items-center justify-between gap-3 font-ui text-xs">
                {saveError ? (
                  <span className="text-ns-destructive">{saveError}</span>
                ) : saveSuccess ? (
                  <span className="text-ns-success">Saved to profile</span>
                ) : deleteSuccess ? (
                  <span className="text-ns-success">Address removed</span>
                ) : addressSaved ? (
                  <span className="flex items-center gap-1.5 text-ns-ink-muted">
                    <CheckCircle2 className="h-3.5 w-3.5 text-ns-success" />
                    On your profile
                  </span>
                ) : (
                  <span className="text-ns-ink-muted">Not on your profile</span>
                )}
                {!addressSaved && (
                  <Button
                    size="sm"
                    onClick={handleSaveWallet}
                    disabled={isSaving}
                  >
                    {isSaving ? "Saving…" : "Save to profile"}
                  </Button>
                )}
              </div>
            </>
          )}
        </SettingsPanel>
      )}

      {WEB3_ENABLED && savedWalletAddress && (
        <SettingsPanel title="Tips received">
          {!hasLifetimeEarnings ? (
            <p className="font-body text-sm text-ns-ink-muted">No tips yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-6">
              <div className="flex items-baseline gap-1.5">
                <span className="font-heading text-3xl font-light leading-none text-ns-ink tabular-nums">
                  {parseFloat(lifetimeEarnings.eth).toFixed(4)}
                </span>
                <span className="font-ui text-xs text-ns-ink-muted">ETH</span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-heading text-3xl font-light leading-none text-ns-ink tabular-nums">
                  {parseFloat(lifetimeEarnings.usdc).toFixed(2)}
                </span>
                <span className="font-ui text-xs text-ns-ink-muted">USDC</span>
              </div>
            </div>
          )}

          {earningStories.length > 0 && (
            <ul className="mt-5 divide-y divide-ns-border border-t border-ns-border">
              {earningStories.map((story) => (
                <li
                  key={story.id}
                  className="flex items-center justify-between gap-4 py-2.5"
                >
                  <Link
                    to={storyPath(story.id, story.title)}
                    className="line-clamp-1 font-body text-sm text-ns-ink transition-colors hover:text-ns-accent"
                  >
                    {story.title}
                  </Link>
                  <span className="flex shrink-0 gap-3 font-ui text-xs tabular-nums text-ns-ink-secondary">
                    {parseFloat(story.earnings.eth) > 0 && (
                      <span>
                        {parseFloat(story.earnings.eth).toFixed(4)} ETH
                      </span>
                    )}
                    {parseFloat(story.earnings.usdc) > 0 && (
                      <span>
                        {parseFloat(story.earnings.usdc).toFixed(2)} USDC
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SettingsPanel>
      )}
    </>
  );
};

export default AccountSettings;
