import api, { getApiErrorMessage } from "./index";

export interface CreditBalance {
  availableCredits: number;
}

/**
 * Platform AI credit balance. The authenticated user is resolved server-side
 * from the Firebase ID token, so the call takes no user id. Credits come only
 * from the free starting grant; nothing in the app adds them.
 */
class CreditService {
  async getBalance(): Promise<CreditBalance> {
    try {
      const { data } = await api.get<CreditBalance>("/getCreditBalance");
      return data;
    } catch (error) {
      throw new Error(
        getApiErrorMessage(error, "Failed to load credit balance"),
      );
    }
  }
}

export const creditService = new CreditService();
