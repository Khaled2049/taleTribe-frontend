import { randomBytes } from "node:crypto";
import type { Auth, UserRecord } from "firebase-admin/auth";

type AuthAdmin = Pick<
  Auth,
  "getUserByEmail" | "createUser" | "updateUser" | "deleteUser" | "setCustomUserClaims" | "revokeRefreshTokens"
>;

/** Marks an account as a member. Existing claims, such as admin, are kept. */
export function withMemberClaim(claims: Record<string, unknown> | undefined) {
  return { ...(claims ?? {}), member: true };
}

const isMember = (user: UserRecord) =>
  user.customClaims?.member === true || user.customClaims?.admin === true;

async function findByEmail(auth: AuthAdmin, email: string): Promise<UserRecord | null> {
  try {
    return await auth.getUserByEmail(email);
  } catch (error) {
    // Only "not found" means there is no account. Any other failure must stop
    // the invite rather than be read as a free email address.
    if ((error as { code?: string }).code === "auth/user-not-found") return null;
    throw error;
  }
}

/**
 * Returns the member account for an approved invite, creating it if needed.
 * It runs before the sign-in link is made, so the link opens an account that
 * exists already and its first token carries the member claim.
 *
 * An account that is not a member did not come from an invite, so credentials
 * set on it earlier are not carried over:
 * - email never verified: replaced, which also drops data tied to its uid;
 * - email verified: kept, because the owner has used it, but its password,
 *   linked providers, second factors and sessions are removed. The sign-up
 *   page sets a new password.
 *
 * A disabled account is refused, so an invite cannot undo a ban.
 */
export async function ensureInvitedAccount(auth: AuthAdmin, rawEmail: string): Promise<string> {
  const email = rawEmail.trim().toLowerCase();
  let user = await findByEmail(auth, email);

  if (user?.disabled) throw new Error("the account for this invite is disabled");

  if (user && !isMember(user)) {
    if (user.emailVerified) {
      await auth.updateUser(user.uid, {
        password: randomBytes(32).toString("base64url"),
        phoneNumber: null,
        providersToUnlink: user.providerData
          .map((provider) => provider.providerId)
          .filter((id) => id !== "password" && id !== "phone"),
        multiFactor: { enrolledFactors: null },
      });
      await auth.revokeRefreshTokens(user.uid);
    } else {
      await auth.deleteUser(user.uid);
      user = null;
    }
  }

  user ??= await auth.createUser({ email, emailVerified: false });
  await auth.setCustomUserClaims(user.uid, withMemberClaim(user.customClaims));
  return user.uid;
}
