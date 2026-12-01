import Link from "next/link";
import { LoginForm } from "./login-form";

const NOTICES: Record<string, string> = {
  inactive: "Your session has ended or your account is not active. Sign in again, or contact an administrator.",
  link: "That link is invalid or has expired. Ask an administrator to resend your invitation, or reset your password.",
  signed_out: "You have been signed out.",
  password_updated: "Your password was updated. Sign in with your new password.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const key = typeof params.notice === "string" ? params.notice : undefined;
  const notice = key ? NOTICES[key] : undefined;

  return (
    <>
      <h1 className="mb-4 text-xl font-semibold text-slate-900">Sign in</h1>
      {notice && <p className="mb-4 rounded-md bg-slate-100 p-3 text-sm text-slate-700">{notice}</p>}
      <LoginForm />
      <p className="mt-4 text-sm">
        <Link href="/reset-password" className="text-blue-700 hover:underline">
          Forgot your password?
        </Link>
      </p>
      <p className="mt-2 text-xs text-slate-500">Accounts are created by invitation only.</p>
    </>
  );
}
