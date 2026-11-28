export interface TokenStorage {
  getRefreshToken(): Promise<string | null>;
  setRefreshToken(token: string): Promise<void>;
  clearRefreshToken(): Promise<void>;
}

/**
 * Web uses HttpOnly cookies for the refresh token, so client-side storage is a no-op.
 * Capacitor and Tauri wrappers provide native secure storage implementations in Phase 5.
 */
export const webCookieTokenStorage: TokenStorage = {
  async getRefreshToken() {
    return null;
  },
  async setRefreshToken() {},
  async clearRefreshToken() {},
};
