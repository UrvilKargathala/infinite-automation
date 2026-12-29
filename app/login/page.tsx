"use client";

import { PasswordInput } from "@/components/ui/PasswordInput";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

function EndedNote() {
  if (!useSearchParams().has("ended")) return null;
  return <p role="status" className="rounded-lg bg-brand-blue/10 px-3 py-2 text-sm text-text-primary mb-6">You&apos;ve been signed out. Sign in again to carry on.</p>;
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    let signedIn = false;
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? "Failed to sign in");
        return;
      }
      // A full page load, so nothing the last person had open is still in memory.
      signedIn = true;
      window.location.replace("/dashboard");
    } catch {
      setError("Failed to sign in. Check your connection and try again.");
    } finally {
      if (!signedIn) setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Left — sign-in form */}
      <div className="flex-1 relative flex items-center justify-center px-6 py-12 overflow-hidden">
        <div className="w-full max-w-sm glass rounded-[28px] p-8">
          <div className="flex items-center gap-3 mb-10">
            <Image src="/logo.png" alt="Infinite Automation" width={44} height={44} className="rounded-xl" />
            <div>
              <h1 className="text-xl font-medium text-text-primary leading-tight">Infinite Automation</h1>
              <p className="text-xs text-text-muted">Operations Dashboard</p>
            </div>
          </div>

          <h2 className="text-2xl font-medium text-text-primary mb-1">Welcome back</h2>
          <p className="text-sm text-text-secondary mb-8">Sign in to your account</p>

          <Suspense><EndedNote /></Suspense>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error && <p className="text-sm text-danger">{error}</p>}
            <Button type="submit" disabled={submitting} className="w-full justify-center">
              {submitting ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </div>
      </div>

      {/* Right — image panel */}
      <div className="hidden lg:flex flex-1 relative overflow-hidden">
        <Image src="/login-bg.jpg" alt="Smart home automation" fill className="object-cover" priority />
        <div className="absolute inset-0 bg-brand-blue/80" />
        <div className="relative z-10 flex flex-col items-center justify-center w-full text-center text-white px-12">
          <div className="flex flex-col items-center rounded-[28px] bg-white/10 border border-white/25 backdrop-blur-xl px-10 py-10">
            <Image src="/logo.png" alt="" width={72} height={72} className="mb-6 rounded-2xl shadow-lg" />
            <h2 className="text-3xl font-medium mb-3">Smart Automation</h2>
            <p className="text-sm opacity-80 max-w-xs leading-relaxed">
              Building intelligent homes and commercial spaces across Australia
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
