
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowRight,
    Eye,
    EyeOff,
    FileSpreadsheet,
    Loader2,
    LockKeyhole,
    Mail,
    ShieldCheck,
    UserRound,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";

export default function SignUpPage() {
    const router = useRouter();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (loading) return;

        setError("");

        if (!name.trim()) {
            setError("အမည်ထည့်သွင်းပါ။");
            return;
        }

        if (password.length < 12) {
            setError("Password အနည်းဆုံး ၁၂ လုံးရှိရပါမည်။");
            return;
        }

        if (password !== confirmPassword) {
            setError("Password နှစ်ခု မတူညီပါ။");
            return;
        }

        setLoading(true);

        try {
            const result = await authClient.signUp.email({
                name: name.trim(),
                email: email.trim().toLowerCase(),
                password,
            });

            //   if (result.error) {
            //     setError(
            //       result.error.message ||
            //         "Account ဖန်တီး၍ မရပါ။"
            //     );
            //     return;

            if (result.error) {
                console.error("Better Auth Sign Up Error:", {
                    status: result.error.status,
                    code: result.error.code,
                    message: result.error.message,
                });

                setError(
                    result.error.message || "Account ဖန်တီး၍ မရပါ။"
                );
                return;
            }

            router.replace("/office");
            router.refresh();
        } catch {
        setError("Server နှင့် ချိတ်ဆက်၍ မရပါ။");
    } finally {
        setLoading(false);
    }
}

return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f5f8ff] px-4 py-8 text-slate-900 dark:bg-[#090f1c] dark:text-white">
        <div className="w-full max-w-[430px]">

            {/* Brand */}
            <div className="mb-7 flex flex-col items-center text-center">
                <div className="mb-4 flex size-16 items-center justify-center rounded-[20px] bg-blue-600 shadow-lg shadow-blue-600/20">
                    <FileSpreadsheet className="size-8 text-white" />
                </div>

                <h1 className="text-2xl font-bold tracking-tight">
                    Binhlaig Office
                </h1>

                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    Smart workspace for your business
                </p>
            </div>

            {/* Sign Up Card */}
            <div className="rounded-[24px] border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8 dark:border-slate-800 dark:bg-slate-900">

                <div className="mb-6">
                    <h2 className="text-xl font-semibold">
                        Create an account
                    </h2>

                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        Office အသုံးပြုရန် Account ဖန်တီးပါ။
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">

                    {/* Full Name */}
                    <div>
                        <label
                            htmlFor="name"
                            className="mb-2 block text-sm font-medium"
                        >
                            Full Name
                        </label>

                        <div className="relative">
                            <UserRound className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />

                            <input
                                id="name"
                                type="text"
                                autoComplete="name"
                                required
                                maxLength={100}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Enter your full name"
                                className="h-12 w-full rounded-xl border border-slate-200 bg-transparent pl-11 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-slate-700"
                            />
                        </div>
                    </div>

                    {/* Email */}
                    <div>
                        <label
                            htmlFor="email"
                            className="mb-2 block text-sm font-medium"
                        >
                            Email Address
                        </label>

                        <div className="relative">
                            <Mail className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />

                            <input
                                id="email"
                                type="email"
                                autoComplete="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="admin@example.com"
                                className="h-12 w-full rounded-xl border border-slate-200 bg-transparent pl-11 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-slate-700"
                            />
                        </div>
                    </div>

                    {/* Password */}
                    <div>
                        <label
                            htmlFor="password"
                            className="mb-2 block text-sm font-medium"
                        >
                            Password
                        </label>

                        <div className="relative">
                            <LockKeyhole className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />

                            <input
                                id="password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="new-password"
                                required
                                minLength={12}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Minimum 12 characters"
                                className="h-12 w-full rounded-xl border border-slate-200 bg-transparent pl-11 pr-12 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-slate-700"
                            />

                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600"
                            >
                                {showPassword ? (
                                    <EyeOff className="size-4" />
                                ) : (
                                    <Eye className="size-4" />
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Confirm Password */}
                    <div>
                        <label
                            htmlFor="confirmPassword"
                            className="mb-2 block text-sm font-medium"
                        >
                            Confirm Password
                        </label>

                        <div className="relative">
                            <LockKeyhole className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />

                            <input
                                id="confirmPassword"
                                type={showConfirm ? "text" : "password"}
                                autoComplete="new-password"
                                required
                                minLength={12}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Confirm your password"
                                className="h-12 w-full rounded-xl border border-slate-200 bg-transparent pl-11 pr-12 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-slate-700"
                            />

                            <button
                                type="button"
                                onClick={() => setShowConfirm(!showConfirm)}
                                aria-label={showConfirm ? "Hide password" : "Show password"}
                                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600"
                            >
                                {showConfirm ? (
                                    <EyeOff className="size-4" />
                                ) : (
                                    <Eye className="size-4" />
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Error Message */}
                    {error && (
                        <div
                            role="alert"
                            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900 dark:bg-red-950/30"
                        >
                            {error}
                        </div>
                    )}

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={loading}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="size-4 animate-spin" />
                                Creating Account...
                            </>
                        ) : (
                            <>
                                Create Account
                                <ArrowRight className="size-4" />
                            </>
                        )}
                    </button>
                </form>

                {/* Sign In Link */}
                <div className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    Already have an account?{" "}
                    <Link
                        href="/sign-in"
                        className="font-semibold text-blue-600 hover:text-blue-700"
                    >
                        Sign In
                    </Link>
                </div>

                <div className="mt-6 flex items-center justify-center gap-2 border-t border-slate-100 pt-5 text-xs text-slate-400 dark:border-slate-800">
                    <ShieldCheck className="size-4 text-blue-600" />
                    Secure Office Registration
                </div>
            </div>

            <p className="mt-7 text-center text-xs text-slate-400">
                © {new Date().getFullYear()} Binhlaig
            </p>
        </div>
    </main>
);
}
