"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, ArrowLeft, RefreshCw } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  requestWhatsAppOtpClient,
  verifyWhatsAppOtpClient,
} from "@/lib/firebase/customers";
import { isValidEmail, isValidPhoneDigits } from "@/lib/customers/analytics";

const COUNTRY_CODES = [
  { code: "+91", label: "IN (+91)" },
  { code: "+1", label: "US (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+971", label: "UAE (+971)" },
  { code: "+65", label: "SG (+65)" },
  { code: "+61", label: "AU (+61)" },
];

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

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [countdown]);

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
      setError(
        err instanceof Error ? err.message : "Failed to send WhatsApp OTP."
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
    <section className="w-full bg-[#F8F5F0] py-14 lg:py-20">
      <div className="max-w-[480px] mx-auto px-6">
        <div className="rounded-[10px] bg-[#EAE3DA] border border-[#D8CFC4] p-7 sm:p-8 shadow-sm">
          <p className="text-center text-[10px] tracking-[0.16em] uppercase text-[#6B5F56]">
            WHATSAPP OTP AUTHENTICATION
          </p>
          <h1 className="mt-2 text-center font-serif text-[28px] uppercase text-[#211A16]">
            {step === "otp"
              ? "VERIFY WHATSAPP OTP"
              : mode === "login"
              ? "CUSTOMER SIGN IN"
              : "CREATE ACCOUNT"}
          </h1>

          {/* Mode Switcher */}
          {step === "form" && (
            <div className="mt-5 grid grid-cols-2 border border-[#D8CFC4] bg-[#F8F5F0] p-1 rounded-[6px]">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`py-2 text-[11px] uppercase tracking-[0.12em] font-medium rounded-[4px] cursor-pointer transition-colors ${
                  mode === "login"
                    ? "bg-[#211A16] text-[#F8F5F0]"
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
                className={`py-2 text-[11px] uppercase tracking-[0.12em] font-medium rounded-[4px] cursor-pointer transition-colors ${
                  mode === "signup"
                    ? "bg-[#211A16] text-[#F8F5F0]"
                    : "text-[#6B5F56] hover:text-[#211A16]"
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {error && (
            <div className="mt-4 p-3 rounded-[6px] bg-red-50 border border-red-200 text-[12px] text-red-700">
              {error}
            </div>
          )}

          {step === "form" ? (
            <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
              {mode === "signup" && (
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Arjun Menon"
                    className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] text-[#211A16]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                  WhatsApp Mobile Number *
                </label>
                <div className="flex gap-2">
                  <select
                    aria-label="Country code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="px-2.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[12.5px] text-[#211A16] shrink-0"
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
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="9876543210"
                    className="flex-1 px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] text-[#211A16]"
                  />
                </div>
              </div>

              {mode === "signup" && (
                <>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      Email Address (Optional)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com (optional)"
                      className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] text-[#211A16]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowOptional((v) => !v)}
                    className="text-[11px] uppercase tracking-[0.1em] text-[#6B5F56] underline hover:text-[#211A16] cursor-pointer"
                  >
                    {showOptional
                      ? "− Hide optional profile details"
                      : "+ Add optional address, gender & DOB"}
                  </button>

                  {showOptional && (
                    <div className="space-y-3 pt-2 border-t border-[#D8CFC4]">
                      <div className="grid grid-cols-2 gap-3">
                        <select
                          value={gender}
                          onChange={(e) => setGender(e.target.value)}
                          className="px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12px]"
                        >
                          <option value="">Gender (Optional)</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                        <input
                          type="date"
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className="px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12px]"
                        />
                      </div>
                      <input
                        value={addressLine}
                        onChange={(e) => setAddressLine(e.target.value)}
                        placeholder="Street Address (Optional)"
                        className="w-full px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12.5px]"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="City"
                          className="px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12.5px]"
                        />
                        <input
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          placeholder="State"
                          className="px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12.5px]"
                        />
                        <input
                          value={pinCode}
                          onChange={(e) => setPinCode(e.target.value)}
                          placeholder="PIN Code"
                          className="px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12.5px]"
                        />
                        <input
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          placeholder="Country"
                          className="px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12.5px]"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase py-3.5 cursor-pointer hover:bg-[#342A24] disabled:opacity-50"
              >
                {loading
                  ? "SENDING WHATSAPP OTP..."
                  : mode === "login"
                  ? "CONTINUE WITH WHATSAPP OTP"
                  : "CONTINUE & SEND WHATSAPP OTP"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <div className="p-3.5 rounded-[8px] bg-[#F8F5F0] border border-[#D8CFC4] text-[12px] text-[#4A403A] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#A98B5E] shrink-0 mt-0.5" />
                <div>
                  <p>
                    A 6-digit verification code was sent via WhatsApp to{" "}
                    <strong className="text-[#211A16]">{normalizedPhone}</strong>.
                  </p>
                  <p className="text-[11px] text-[#6B5F56] mt-0.5">
                    Valid for 5 minutes. Do not share this code with anyone.
                  </p>
                </div>
              </div>

              {previewOtpHint && (
                <div className="p-2.5 rounded-[6px] bg-amber-50 border border-amber-200 text-[11.5px] text-amber-900">
                  Local Preview Mode OTP: <strong className="font-mono tracking-widest">{previewOtpHint}</strong>
                </div>
              )}

              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                  Enter 6-Digit OTP *
                </label>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="• • • • • •"
                  className="w-full px-4 py-3 bg-[#FFFFFF] border border-[#D8CFC4] text-center font-mono text-[20px] tracking-[0.4em] text-[#211A16]"
                />
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase py-3.5 cursor-pointer hover:bg-[#342A24] disabled:opacity-50"
              >
                {loading ? "VERIFYING OTP..." : "VERIFY & CONTINUE"}
              </button>

              <div className="flex items-center justify-between pt-2 text-[11.5px]">
                <button
                  type="button"
                  onClick={() => {
                    setStep("form");
                    setError("");
                  }}
                  className="inline-flex items-center gap-1 text-[#6B5F56] hover:text-[#211A16] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Change Phone Number
                </button>

                <button
                  type="button"
                  disabled={countdown > 0 || loading}
                  onClick={() => handleRequestOtp()}
                  className="inline-flex items-center gap-1 text-[#211A16] font-medium hover:text-[#A98B5E] disabled:text-[#8A8077] cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className="w-3 h-3" />
                  {countdown > 0 ? `Resend in ${countdown}s` : "Resend OTP"}
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-[#D8CFC4] text-center text-[11px] text-[#6B5F56]">
            Store administrator?{" "}
            <Link href="/admin" className="underline text-[#211A16]">
              Sign in at Admin Portal
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
