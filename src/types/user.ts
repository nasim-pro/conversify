/** A user as exposed by the public API. Passwords are never included. */
export interface User {
  _id: string;
  name: string;
  email?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** The payload returned after a successful registration or login. */
export interface AuthSession {
  token: string;
  user: User;
}

/** The identity attached to an authenticated HTTP request. */
export interface AuthenticatedUser {
  id: string;
  name?: string;
  email?: string;
}
