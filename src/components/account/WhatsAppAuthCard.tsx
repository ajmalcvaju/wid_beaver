"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  User,
  Mail,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  requestWhatsAppOtpClient,
  verifyWhatsAppOtpClient,
} from "@/lib/firebase/customers";
import { isValidEmail, isValidPhoneDigits } from "@/lib/customers/analytics";

const COUNTRY_CODES = [
  { code: "+91", label: "IN +91" },
  { code: "+1", label: "US +1" },
  { code: "+44", label: "UK +44" },
  { code: "+971", label: "UAE +971" },
  { code: "+65", label: "SG +65" },
  { code: "+61", label: "AU +61" },
];

function WhatsAppGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.95L0 24l6.33-1.66a11.85 11.85 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.84 9.84 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.82 9.82 0 0 1 2.89 7c0 5.45-4.44 9.89-9.88 9.89Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
    </svg>
  );
}

export function WhatsAppAuthCard() {
  const { signInWithWhatsAppSession } = useStore();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [step, setStep] = useState<"form" | "otp">("form");

  // Phone + Profile Fields
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [showOptional, setShowOptional] = useState(false);
  const [gender, setGender] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [country, setCountry] = useState("India");

  // OTP State
  const [normalizedPhone, setNormalizedPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [previewOtpHint, setPreviewOtpHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [countdown]);

  useEffect(() => {
    if (step === "otp") {
      setTimeout(() => otpInputRefs.current[0]?.focus(), 50);
    }
  }, [step]);

  const otpDigits = Array.from({ length: 6 }, (_, i) => otp[i] || "");

  function handleOtpBoxChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = otpDigits.slice();
      next[index] = "";
      setOtp(next.join(""));
      return;
    }
    // Support pasting or autofilling multiple digits
    if (cleaned.length > 1) {
      const merged = cleaned.slice(0, 6);
      setOtp(merged);
      const focusIdx = Math.min(merged.length, 5);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }
    const next = otpDigits.slice();
    next[index] = cleaned;
    setOtp(next.join(""));
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      const next = otpDigits.slice();
      next[index - 1] = "";
      setOtp(next.join(""));
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    setOtp(pasted);
    const focusIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[focusIdx]?.focus();
  }

  async function handleRequestOtp(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");

    if (!isValidPhoneDigits(phoneNumber)) {
      setError("Please enter a valid mobile number (7–15 digits).");
      return;
    }
    if (mode === "signup") {
      if (!fullName.trim()) {
        setError("Full Name is required.");
        return;
      }
      if (email.trim() && !isValidEmail(email)) {
        setError("Please enter a valid email address or leave it blank.");
        return;
      }
    }

    setLoading(true);
    try {
      const res = await requestWhatsAppOtpClient({
        mode,
        countryCode,
        phoneNumber,
        profile:
          mode === "signup"
            ? {
                fullName: fullName.trim(),
                email: email.trim(),
                gender,
                dateOfBirth,
                addressLine: addressLine.trim(),
                city: city.trim(),
                state: stateName.trim(),
                pinCode: pinCode.trim(),
                country: country.trim() || "India",
              }
            : undefined,
      });
      setNormalizedPhone(res.normalizedPhone);
      setCountdown(res.resendCooldownSeconds);
      setPreviewOtpHint(res.previewOtp || "");
      setOtp("");
      setStep("otp");
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      const isTechnical =
        !raw ||
        raw.includes("{") ||
        raw.includes("OAuthException") ||
        raw.includes("API access") ||
        raw.includes("Failed to fetch");
      setError(
        isTechnical
          ? "We're unable to send a WhatsApp verification code right now. Please try again in a few minutes or contact support@wildbeaver.in."
          : raw
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await verifyWhatsAppOtpClient({
        mode,
        normalizedPhone,
        otp,
        profile:
          mode === "signup"
            ? {
                fullName: fullName.trim(),
                email: email.trim(),
                gender,
                dateOfBirth,
                addressLine: addressLine.trim(),
                city: city.trim(),
                state: stateName.trim(),
                pinCode: pinCode.trim(),
                country: country.trim() || "India",
              }
            : undefined,
      });
      await signInWithWhatsAppSession(res.customToken, res.profile);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "OTP verification failed."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="w-full min-h-[78vh] bg-[#F8F5F0] py-12 sm:py-16 lg:py-20 flex items-center">
      <div className="w-full max-w-[460px] mx-auto px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] shadow-[0_20px_55px_rgba(33,26,22,0.08)]">
          {/* Subtle Top Accent Bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-[#211A16] via-[#A98B5E] to-[#211A16]" />

          <div className="p-6 sm:p-9">
            {/* Brand Logo & WhatsApp Verified Pill */}
            <div className="flex flex-col items-center text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/wildbeaver-logo.png"
                alt="WILDBEAVER"
                width={974}
                height={199}
                className="h-9 sm:h-10 w-auto object-contain mb-3.5"
              />

              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] text-[10px] font-semibold tracking-[0.12em] uppercase text-[#15803D]">
                <WhatsAppGlyph className="w-3.5 h-3.5 text-[#25D366]" />
                WhatsApp OTP Login
              </span>

              <h1 className="mt-3.5 font-serif text-[26px] sm:text-[30px] leading-tight tracking-[0.04em] uppercase text-[#211A16]">
                {step === "otp"
                  ? "Verify Your Code"
                  : mode === "login"
                  ? "Welcome Back"
                  : "Join WildBeaver"}
              </h1>

              <p className="mt-1.5 text-[12.5px] text-[#6B5F56] max-w-[320px] leading-relaxed">
                {step === "otp"
                  ? "Enter the 6-digit verification code we just sent to your WhatsApp."
                  : mode === "login"
                  ? "Sign in instantly with your WhatsApp number — no password needed."
                  : "Create your account for faster checkout, live order tracking & exclusive drops."}
              </p>
            </div>

            {/* Mode Switcher */}
            {step === "form" && (
              <div className="mt-6 grid grid-cols-2 bg-[#F4EFE8] border border-[#E7DFD5] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError("");
                  }}
                  className={`py-2.5 text-[11px] uppercase tracking-[0.14em] font-semibold rounded-[9px] cursor-pointer transition-all duration-200 ${
                    mode === "login"
                      ? "bg-[#211A16] text-[#F8F5F0] shadow-sm"
                      : "text-[#6B5F56] hover:text-[#211A16]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError("");
                  }}
                  className={`py-2.5 text-[11px] uppercase tracking-[0.14em] font-semibold rounded-[9px] cursor-pointer transition-all duration-200 ${
                    mode === "signup"
                      ? "bg-[#211A16] text-[#F8F5F0] shadow-sm"
                      : "text-[#6B5F56] hover:text-[#211A16]"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="mt-4 px-3.5 py-3 rounded-xl bg-amber-50 border border-amber-200/90 text-[12px] text-amber-900 leading-relaxed break-words">
                {error}
              </div>
            )}

            {step === "form" ? (
              <form onSubmit={handleRequestOtp} className="mt-6 space-y-4">
                {mode === "signup" && (
                  <div>
                    <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                      Full Name <span className="text-[#A98B5E]">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <User className="w-4 h-4 text-[#8E8278] absolute left-3.5 pointer-events-none" />
                      <input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Arjun Menon"
                        className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13.5px] text-[#211A16] placeholder:text-[#9C9187] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                    WhatsApp Mobile Number <span className="text-[#A98B5E]">*</span>
                  </label>
                  <div className="flex items-stretch rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] overflow-hidden focus-within:bg-[#FFFFFF] focus-within:border-[#211A16] focus-within:ring-2 focus-within:ring-[#211A16]/10 transition-all">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="pl-3 pr-2 py-3 bg-transparent text-[13px] font-medium text-[#211A16] border-r border-[#E5DDD2] focus:outline-none shrink-0 cursor-pointer"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      type="tel"
                      inputMode="numeric"
                      value={phoneNumber}
                      onChange={(e) =>
                        setPhoneNumber(e.target.value.replace(/[^\d\s-]/g, ""))
                      }
                      placeholder="98765 43210"
                      className="flex-1 min-w-0 px-3.5 py-3 bg-transparent text-[14px] tracking-[0.03em] text-[#211A16] placeholder:text-[#9C9187] focus:outline-none"
                    />
                  </div>
                </div>

                {mode === "signup" && (
                  <>
                    <div>
                      <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                        Email Address{" "}
                        <span className="font-normal text-[#8E8278] lowercase tracking-normal">
                          (optional)
                        </span>
                      </label>
                      <div className="relative flex items-center">
                        <Mail className="w-4 h-4 text-[#8E8278] absolute left-3.5 pointer-events-none" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13.5px] text-[#211A16] placeholder:text-[#9C9187] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowOptional((v) => !v)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-dashed border-[#D8CFC4] text-[11px] font-medium uppercase tracking-[0.1em] text-[#5C5148] hover:border-[#211A16]/40 hover:text-[#211A16] cursor-pointer transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#A98B5E]" />
                          Optional profile &amp; shipping details
                        </span>
                        {showOptional ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>

                      {showOptional && (
                        <div className="mt-3 p-4 rounded-xl bg-[#FAF8F5] border border-[#E7DFD5] space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[9.5px] uppercase tracking-[0.1em] text-[#6B5F56] mb-1">
                                Gender
                              </label>
                              <select
                                value={gender}
                                onChange={(e) => setGender(e.target.value)}
                                className="w-full px-3 py-2.5 rounded-lg bg-[#FFFFFF] border border-[#DFD6CB] text-[12.5px] text-[#211A16] focus:border-[#211A16] focus:outline-none"
                              >
                                <option value="">Select</option>
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                                <option value="Other">Other</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[9.5px] uppercase tracking-[0.1em] text-[#6B5F56] mb-1">
                                Date of Birth
                              </label>
                              <input
                                type="date"
                                value={dateOfBirth}
                                onChange={(e) => setDateOfBirth(e.target.value)}
                                className="w-full px-3 py-2.5 rounded-lg bg-[#FFFFFF] border border-[#DFD6CB] text-[12.5px] text-[#211A16] focus:border-[#211A16] focus:outline-none"
                              />
                            </div>
                          </div>

                          <input
                            value={addressLine}
                            onChange={(e) => setAddressLine(e.target.value)}
                            placeholder="Street Address / Flat / Landmark"
                            className="w-full px-3 py-2.5 rounded-lg bg-[#FFFFFF] border border-[#DFD6CB] text-[12.5px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:outline-none"
                          />

                          <div className="grid grid-cols-2 gap-2.5">
                            <input
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              placeholder="City"
                              className="px-3 py-2.5 rounded-lg bg-[#FFFFFF] border border-[#DFD6CB] text-[12.5px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:outline-none"
                            />
                            <input
                              value={stateName}
                              onChange={(e) => setStateName(e.target.value)}
                              placeholder="State"
                              className="px-3 py-2.5 rounded-lg bg-[#FFFFFF] border border-[#DFD6CB] text-[12.5px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:outline-none"
                            />
                            <input
                              value={pinCode}
                              onChange={(e) => setPinCode(e.target.value)}
                              placeholder="PIN Code"
                              className="px-3 py-2.5 rounded-lg bg-[#FFFFFF] border border-[#DFD6CB] text-[12.5px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:outline-none"
                            />
                            <input
                              value={country}
                              onChange={(e) => setCountry(e.target.value)}
                              placeholder="Country"
                              className="px-3 py-2.5 rounded-lg bg-[#FFFFFF] border border-[#DFD6CB] text-[12.5px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="group w-full mt-2 inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11.5px] font-semibold tracking-[0.15em] uppercase py-3.5 px-5 cursor-pointer hover:bg-[#332822] active:scale-[0.99] transition-all shadow-[0_8px_20px_rgba(33,26,22,0.18)] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sending WhatsApp OTP...
                    </>
                  ) : (
                    <>
                      <WhatsAppGlyph className="w-4 h-4 text-[#25D366]" />
                      {mode === "login"
                        ? "Send WhatsApp OTP"
                        : "Create Account via WhatsApp"}
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-5">
                <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E5DDD2] text-[12px] text-[#4A403A] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] flex items-center justify-center shrink-0">
                    <WhatsAppGlyph className="w-4 h-4 text-[#25D366]" />
                  </div>
                  <div>
                    <p className="leading-snug">
                      Sent to{" "}
                      <strong className="text-[#211A16] font-semibold">
                        {normalizedPhone}
                      </strong>
                    </p>
                    <p className="text-[11px] text-[#6B5F56] mt-0.5">
                      Code expires in 5 minutes. Never share it with anyone.
                    </p>
                  </div>
                </div>

                {previewOtpHint && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11.5px] text-amber-900 text-center">
                    Local Preview Mode OTP:{" "}
                    <strong className="font-mono tracking-widest text-[13px]">
                      {previewOtpHint}
                    </strong>
                  </div>
                )}

                <div>
                  <label className="block text-center text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#5C5148] mb-2.5">
                    Enter 6-Digit Code
                  </label>
                  <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={idx === 0 ? "one-time-code" : "off"}
                        maxLength={6}
                        value={digit}
                        onChange={(e) => handleOtpBoxChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                        aria-label={`OTP digit ${idx + 1}`}
                        className="w-full h-12 sm:h-13 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-center font-mono text-[20px] font-semibold text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/12 focus:outline-none transition-all"
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11.5px] font-semibold tracking-[0.15em] uppercase py-3.5 px-5 cursor-pointer hover:bg-[#332822] active:scale-[0.99] transition-all shadow-[0_8px_20px_rgba(33,26,22,0.18)] disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#25D366]" />
                      Verify &amp; Continue
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between pt-1 text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("form");
                      setError("");
                    }}
                    className="inline-flex items-center gap-1.5 text-[#6B5F56] hover:text-[#211A16] cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Change number
                  </button>

                  <button
                    type="button"
                    disabled={countdown > 0 || loading}
                    onClick={() => handleRequestOtp()}
                    className="inline-flex items-center gap-1.5 text-[#211A16] font-semibold hover:text-[#A98B5E] disabled:text-[#9C9187] cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {countdown > 0 ? `Resend in ${countdown}s` : "Resend OTP"}
                  </button>
                </div>
              </form>
            )}

            {/* Trust Highlights */}
            <div className="mt-6 pt-5 border-t border-[#EFE8DF] grid grid-cols-3 gap-2 text-center">
              <div className="flex flex-col items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#A98B5E]" />
                <span className="text-[9.5px] uppercase tracking-[0.08em] text-[#6B5F56]">
                  Official Meta
                </span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-[#A98B5E]" />
                <span className="text-[9.5px] uppercase tracking-[0.08em] text-[#6B5F56]">
                  No Password
                </span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <WhatsAppGlyph className="w-3.5 h-3.5 text-[#25D366]" />
                <span className="text-[9.5px] uppercase tracking-[0.08em] text-[#6B5F56]">
                  Instant OTP
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
