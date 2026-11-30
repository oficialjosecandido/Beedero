import { AuthScreen } from '@/components/auth-screen';

export default function LoginScreen() {
  return (
    <AuthScreen
      title="Log in"
      submitLabel="Email me a sign-in code"
      alternateLabel="New here? Create an account"
      alternateHref="/register"
      footnote="The same code creates an account if you don't have one yet."
    />
  );
}
