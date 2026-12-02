"use client";

import { useEffect, useRef, useState } from "react";

import {
  ChevronDown,
  ShieldCheck,
  UserRound,
  Loader2,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";
import SignOutButton from "@/components/auth/sign-out-button";

export default function UserProfile() {
  const { data: session, isPending } =
    authClient.useSession();

  const [open, setOpen] = useState(false);

  const [imageFailed, setImageFailed] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);

  const user = session?.user;

  const name =
    user?.name?.trim() ||
    user?.email?.split("@")[0] ||
    "Office User";

  const email = user?.email || "";

  const initials = Array.from(name)
    .slice(0, 1)
    .join("")
    .toUpperCase();

  useEffect(() => {
    setImageFailed(false);
  }, [user?.image]);

  // Close dropdown when clicking outside

  useEffect(() => {
    if (!open) return;

    function handleOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !profileRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutside
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutside
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [open]);

  // Session Loading

  if (isPending) {
    return (
      <div className="flex size-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
        <Loader2 className="size-5 animate-spin text-slate-500" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  function Avatar({
    large = false,
  }: {
    large?: boolean;
  }) {
    const size = large
      ? "size-12 text-lg"
      : "size-9 text-sm";

    return (
      <div
        className={`${size} flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-600 font-semibold text-white`}
      >
        {user?.image && !imageFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.image}
            alt={name}
            onError={() => setImageFailed(true)}
            className="size-full object-cover"
          />
        ) : initials ? (
          initials
        ) : (
          <UserRound className="size-5" />
        )}
      </div>
    );
  }

  return (
    <div
      ref={profileRef}
      className="relative shrink-0"
    >
      {/* Profile Button */}

      <button
        type="button"
        aria-label="User profile"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-xl p-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <Avatar />

        <div className="hidden max-w-36 text-left sm:block">
          <p className="truncate text-xs font-semibold">
            {name}
          </p>

          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Business Account
          </p>
        </div>

        <ChevronDown
          className={`size-4 text-slate-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Profile Dropdown */}

      {open && (
        <div className="absolute right-0 top-full z-50 mt-3 w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">

          {/* Account Information */}

          <div className="flex items-center gap-3 p-4">
            <Avatar large />

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {name}
              </p>

              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {email}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* Business Account */}

          <div className="flex items-center gap-3 px-4 py-4">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="size-5" />
            </div>

            <div>
              <p className="text-sm font-medium">
                Business Account
              </p>

              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Authenticated user
              </p>
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* Sign Out */}

          <div className="p-3">
            <SignOutButton />
          </div>

        </div>
      )}
    </div>
  );
}