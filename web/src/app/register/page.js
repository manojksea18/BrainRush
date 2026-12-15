import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Sign up · BrainRush" };
export default function RegisterPage() {
  return <AuthForm mode="register" />;
}
