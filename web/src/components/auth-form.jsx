"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Brand } from "@/components/brand";
import { api } from "@/lib/api";

export function AuthForm({ mode }) {
  const isRegister = mode === "register";
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setPending(true);
    try {
      await api(`/auth/${mode}`, { method: "POST", body: Object.fromEntries(new FormData(e.currentTarget)) });
      router.push("/dashboard");
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6">
      <Brand />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{isRegister ? "Create your account" : "Welcome back"}</CardTitle>
          <CardDescription>{isRegister ? "Track XP, streaks and personal bests." : "Log in to keep your streak alive."}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            {isRegister && (
              <div className="grid gap-2">
                <Label htmlFor="username">Username</Label>
                <Input id="username" name="username" pattern="[A-Za-z0-9_]{3,24}" title="3-24 letters, numbers or underscores" required />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" minLength={isRegister ? 8 : 1}
                autoComplete={isRegister ? "new-password" : "current-password"} required />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={pending}>{pending ? "Please wait…" : isRegister ? "Sign up" : "Log in"}</Button>
            <p className="text-center text-sm text-muted-foreground">
              {isRegister ? "Already playing? " : "New here? "}
              <Link className="text-primary underline-offset-4 hover:underline" href={isRegister ? "/login" : "/register"}>
                {isRegister ? "Log in" : "Create an account"}
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
