import { AuthScreen } from '@/components/auth-screen';

export default function RegisterScreen() {
  return (
    <AuthScreen
      title="Join Beedero free"
      subtitle="Founders, talent, advisors and investors — free personal profiles with organisation-confirmed credibility. Organisations start from €33/year."
      submitLabel="Email me a sign-up code"
      alternateLabel="Already have an account? Log in"
      alternateHref="/login"
      footnote="By creating an account you agree to the Terms and the Privacy Policy."
    />
  );
}
