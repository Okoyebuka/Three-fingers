import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { completeBuyer, completeSeller, type BuyerFields, type SellerFields } from "@/lib/marketplace/api";
import { emailSignUp, passwordProblem } from "@/lib/marketplace/email-auth";
import { BANKS, SEX_OPTIONS } from "@/lib/marketplace/types";
import { Field } from "@/components/market";
import { useStudio } from "@/components/shell";

export function BuyerJoin({ signedIn }: { signedIn: boolean }) {
  const navigate = useNavigate();
  const studio = useStudio();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const fields: BuyerFields = {
      username: String(form.get("username") ?? ""),
      firstName: String(form.get("firstName") ?? ""),
      lastName: String(form.get("lastName") ?? ""),
      age: Number(form.get("age")),
      location: String(form.get("location") ?? ""),
      acceptedTerms: terms,
    };
    if (!signedIn) {
      const email = String(form.get("email") ?? "").trim();
      const password = String(form.get("password") ?? "");
      const confirm = String(form.get("confirm") ?? "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError("Enter a valid email address.");
        return;
      }
      const passwordError = passwordProblem(password, confirm);
      if (passwordError) {
        setError(passwordError);
        return;
      }
      setBusy(true);
      try {
        await emailSignUp({ email, password, name: `${fields.firstName} ${fields.lastName}`.trim() });
      } catch (err) {
        setBusy(false);
        setError(err instanceof Error ? err.message : "Could not create the account.");
        return;
      }
    }
    setBusy(true);
    const result = await completeBuyer({ data: fields });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    studio.adopt(result.data);
    void navigate({ to: "/dashboard" });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      {!signedIn ? (
        <>
          <Field label="Email (required)"><input className="field" name="email" type="email" autoComplete="email" required /></Field>
          <Field label="Password (required)" hint="At least 8 characters, with a letter and a number.">
            <input className="field" name="password" type="password" autoComplete="new-password" required />
          </Field>
          <Field label="Confirm password (required)">
            <input className="field" name="confirm" type="password" autoComplete="new-password" required />
          </Field>
        </>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name (required)"><input className="field" name="firstName" required /></Field>
        <Field label="Last name (required)"><input className="field" name="lastName" required /></Field>
      </div>
      <Field label="Username (required)"><input className="field" name="username" autoComplete="username" required /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Age (required, ${studio.config.minAge}+)`}><input className="field" name="age" type="number" min={studio.config.minAge} max={120} required /></Field>
        <Field label="Location (required)"><input className="field" name="location" placeholder="City" required /></Field>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={terms} onChange={(event) => setTerms(event.target.checked)} />
        <span>I accept the terms and the privacy notice. This box starts unchecked.</span>
      </label>
      {error ? <p className="text-sm text-clay-deep">{error}</p> : null}
      <button className="btn btn-clay" type="submit" disabled={busy || !terms}>{busy ? "Saving…" : "Create buyer account"}</button>
    </form>
  );
}

export function SellerJoin({ signedIn }: { signedIn: boolean }) {
  const navigate = useNavigate();
  const studio = useStudio();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(false);
  const [agree, setAgree] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const fields: SellerFields = {
      username: String(form.get("username") ?? ""),
      firstName: String(form.get("firstName") ?? ""),
      lastName: String(form.get("lastName") ?? ""),
      age: Number(form.get("age")),
      location: String(form.get("location") ?? ""),
      acceptedTerms: terms,
      address: String(form.get("address") ?? ""),
      phone: String(form.get("phone") ?? ""),
      sex: String(form.get("sex") ?? ""),
      bankName: String(form.get("bankName") ?? ""),
      bankAccountName: String(form.get("bankAccountName") ?? ""),
      bankAccountNumber: String(form.get("bankAccountNumber") ?? ""),
      acceptedAgreement: agree,
      displayName: String(form.get("displayName") ?? ""),
    };
    if (!signedIn) {
      const email = String(form.get("email") ?? "").trim();
      const password = String(form.get("password") ?? "");
      const confirm = String(form.get("confirm") ?? "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError("Enter a valid email address.");
        return;
      }
      const passwordError = passwordProblem(password, confirm);
      if (passwordError) {
        setError(passwordError);
        return;
      }
      setBusy(true);
      try {
        await emailSignUp({ email, password, name: `${fields.firstName} ${fields.lastName}`.trim() });
      } catch (err) {
        setBusy(false);
        setError(err instanceof Error ? err.message : "Could not create the account.");
        return;
      }
    }
    setBusy(true);
    const result = await completeSeller({ data: fields });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    studio.adopt(result.data);
    void navigate({ to: "/seller/upload" });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-8">
      <section className="grid gap-4">
        <h2 className="font-display text-2xl">You</h2>
        {!signedIn ? (
          <>
            <Field label="Email (required)"><input className="field" name="email" type="email" required /></Field>
            <Field label="Password (required)"><input className="field" name="password" type="password" required /></Field>
            <Field label="Confirm password (required)"><input className="field" name="confirm" type="password" required /></Field>
          </>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name (required)"><input className="field" name="firstName" required /></Field>
          <Field label="Last name (required)"><input className="field" name="lastName" required /></Field>
        </div>
        <Field label="Public studio name"><input className="field" name="displayName" placeholder="Shown on your work" /></Field>
        <Field label="Username (required)"><input className="field" name="username" required /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Age (required)"><input className="field" name="age" type="number" min={studio.config.minAge} required /></Field>
          <Field label="City (required)"><input className="field" name="location" required /></Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Sex (required)</legend>
          <div className="grid gap-2">
            {SEX_OPTIONS.map((option) => (
              <label key={option} className="flex items-center gap-2 text-sm">
                <input type="radio" name="sex" value={option} required />
                {option}
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      <section className="grid gap-4">
        <h2 className="font-display text-2xl">Studio and payout</h2>
        <Field label="Address (required)" hint="Used for payouts and delivery. Not shown on the artwork page.">
          <textarea className="field" name="address" required />
        </Field>
        <Field label="Phone (required)" hint="Shown on a work only if you later turn sharing on.">
          <input className="field" name="phone" required />
        </Field>
        <Field label="Bank (required)">
          <select className="field" name="bankName" required defaultValue="">
            <option value="" disabled>Choose a bank</option>
            {BANKS.map((bank) => <option key={bank}>{bank}</option>)}
          </select>
        </Field>
        <Field label="Account name (required)"><input className="field" name="bankAccountName" required /></Field>
        <Field label="Account number (required)" hint="10 digits. We check the format only. A live bank enquiry is not connected.">
          <input className="field" name="bankAccountNumber" inputMode="numeric" required />
        </Field>
      </section>
      <section className="grid gap-3 rounded-3xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl">Agreement</h2>
        <p className="text-sm text-ink-soft">
          I authorize Three Fingers to deduct a studio fee from my proceeds on every successfully completed sale. The fee is not added on top of the buyer’s price. A full refund reverses the fee. I will not list a work priced at or below the fee. Bank details stay off public pages.
        </p>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={terms} onChange={(event) => setTerms(event.target.checked)} />
          <span>I accept the terms of use.</span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(event) => setAgree(event.target.checked)} />
          <span>I explicitly accept the seller fee agreement. This box starts unchecked.</span>
        </label>
      </section>
      {error ? <p className="text-sm text-clay-deep">{error}</p> : null}
      <button className="btn btn-clay" disabled={busy || !terms || !agree} type="submit">
        {busy ? "Opening studio…" : "Open my studio"}
      </button>
    </form>
  );
}
