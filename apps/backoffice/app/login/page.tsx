import { redirect } from 'next/navigation';
import { LoginForm } from '../../components/login/login-form';
import { homeFor } from '../../lib/server';
import { getCurrentUser } from '../../lib/shared/session';

export const metadata = { title: 'Sign in' };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  return <LoginForm />;
}
