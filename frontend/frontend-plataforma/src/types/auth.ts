export type UserRole = 'ADMIN' | 'THERAPIST';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
}

/** Conta como a tela de Usuários a vê (GET /oauth/v1/users). */
export interface ManagedUser extends AuthUser {
  active: boolean;
}
