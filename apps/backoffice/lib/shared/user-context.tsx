'use client';
import * as React from 'react';
import type { UserDto } from '@whitebank/core/shared';

const UserContext = React.createContext<UserDto | null>(null);

export function UserProvider({ user, children }: { user: UserDto; children: React.ReactNode }) {
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

export function useUser(): UserDto {
  const user = React.useContext(UserContext);
  if (!user) throw new Error('useUser needs a signed-in user');
  return user;
}
