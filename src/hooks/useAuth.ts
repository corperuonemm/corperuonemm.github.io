
import { useContext } from 'react';
import { AuthContext, type AuthContextType, type UserRoleType } from '@/components/auth/AuthProvider';

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Export UserRoleType directly from here if it's defined in AuthProvider and needed elsewhere
export type { UserRoleType };

