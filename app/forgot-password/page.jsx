import Link from "next/link";
import { KeyRound } from "lucide-react";

// There is no self-service password reset. Only a school admin can set a new
// password, so this page explains how to ask for one.
const STEPS = [
  {
    title: "Contact the school office",
    text: "Visit or call the office, and ask for a Rosary School Portal password reset.",
  },
  {
    title: "Share your login ID",
    text: "Parents: your child's admission number. Teachers: your employee ID. Admins: your username, given to another school admin.",
  },
  {
    title: "Sign in with your new password",
    text: "Once the office confirms who you are, a school admin will set a new password for you.",
  },
];

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F3F7FE] px-4 py-10">
      <section className="w-full max-w-lg rounded-3xl border border-[#D9E7F7] bg-white p-6 shadow-xl sm:p-9">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#0075FF]">
            <KeyRound size={32} aria-hidden="true" />
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-[#0075FF]">
            Rosary School
          </p>
          <h1 className="mt-2 text-2xl font-bold text-[#0B3A67]">
            Forgot your password?
          </h1>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            Passwords can&apos;t be reset online. The school office can set a new
            one for you.
          </p>
        </div>

        <ol className="mt-6 space-y-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EAF4FF] text-sm font-bold text-[#0075FF]"
              >
                {index + 1}
              </span>
              <div>
                <h2 className="text-sm font-semibold text-[#0B3A67]">{step.title}</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <p className="mt-6 rounded-xl bg-[#F3F7FE] px-4 py-3 text-sm leading-6 text-slate-600">
          The school will never ask for your current password. Don&apos;t share it
          by email or message.
        </p>

        <div className="mt-6 text-center">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0B3A67] px-5 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0075FF]"
          >
            Back to login
          </Link>
        </div>
      </section>
    </main>
  );
}
