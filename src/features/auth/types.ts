export interface AuthUser {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  gender: string;
  image: string;
}

/**
 * DummyJSON returned `token` before it moved to `accessToken`; both shapes are
 * accepted so the app keeps working whichever version is deployed.
 */
export interface LoginResponse extends AuthUser {
  accessToken?: string;
  refreshToken?: string;
  token?: string;
}

export interface RefreshResponse {
  accessToken?: string;
  refreshToken?: string;
  token?: string;
}

export interface LoginCredentials {
  /** DummyJSON authenticates on username; an email is accepted and mapped. */
  identifier: string;
  password: string;
  rememberMe: boolean;
}

export type AuthStatus = 'idle' | 'restoring' | 'authenticated' | 'unauthenticated';
