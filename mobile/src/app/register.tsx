import { AuthScreen } from '@/components/auth-screen';

export default function RegisterScreen() {
  return (
    <AuthScreen
      title="Join Beedero free"
      subtitle="Founders, talent, advisors and investors — free personal profiles with organisation-confirmed credibility. Startups and companies are free for now."
      submitLabel="Email me a sign-up code"
      alternateLabel="Already have an account? Log in"
      alternateHref="/login"
      footnote="By creating an account you agree to the Terms and the Privacy Policy."
    />
  );
}
