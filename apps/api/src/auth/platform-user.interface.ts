export interface AccessTokenClaims {
  sub: string;
  role: string;
  use: 'access';
  schoolId?: string;
  iat?: number;
  exp?: number;
}
