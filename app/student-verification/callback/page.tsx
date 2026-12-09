"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";

export default function StudentVerificationCallback() {
  const [message, setMessage] = useState("Confirming your university verification…");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    async function complete() {
      try {
        const verificationId = new URLSearchParams(window.location.search).get("verificationId");
        if (!verificationId) throw new Error("Studid did not return a verification reference. Please start again.");
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        if (!supabaseUrl || !supabaseAnonKey) throw new Error("Your Braverton session could not be checked.");
        const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) throw new Error("Sign in to the same Braverton account you used to start verification.");
        const response = await fetch("/api/student-verification/complete", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({ verificationId }),
          cache: "no-store",
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.verified !== true) {
          throw new Error(result.error || "Your student status could not be verified.");
        }
        if (!active) return;
        setSuccess(true);
        setMessage("Your student status is verified. The 40% discount will be applied automatically to your first eligible Standard or Pro checkout.");
      } catch (error) {
        if (!active) return;
        setMessage(error instanceof Error ? error.message : "Student verification could not be completed.");
      }
    }
    void complete();
    return () => { active = false; };
  }, []);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-5 py-16 text-center">
      <div className="w-full rounded-2xl border border-white/10 bg-white/[.03] p-7 sm:p-9">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-zinc-400">Braverton student verification</p>
        <h1 className="mt-4 text-3xl font-black tracking-tight text-white">
          {success ? "Verification complete" : "Checking student status"}
        </h1>
        <p className="mt-4 text-sm leading-7 text-zinc-300" role="status" aria-live="polite">{message}</p>
        <Link href="/pricing?student=verified" className="mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-black hover:bg-zinc-200">
          Return to pricing
        </Link>
      </div>
    </main>
  );
}
