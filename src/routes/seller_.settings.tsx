import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Field, SellerFrame } from "@/components/market";
import { useStudio } from "@/components/shell";
import { acceptCurrentFee, getAgreement, getMyBank, updateBank, updateSellerProfile } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";
import { BANKS } from "@/lib/marketplace/types";

export const Route = createFileRoute("/seller_/settings")({ component: SettingsPage });

function SettingsPage() {
  return <SellerFrame><Settings /></SellerFrame>;
}

function Settings() {
  const studio = useStudio();
  const profile = studio.profile;
  const [message, setMessage] = useState("");
  const [bank, setBank] = useState({ bankName: "", bankAccountName: "", bankAccountNumber: "" });
  const [agreement, setAgreement] = useState<Awaited<ReturnType<typeof getAgreement>> | null>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    void getMyBank().then((result) => {
      if (result.ok && result.data) setBank(result.data);
    });
    void getAgreement().then(setAgreement);
  }, []);

  if (!profile) return null;

  function onProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void updateSellerProfile({
      data: {
        firstName: String(form.get("firstName") ?? ""),
        lastName: String(form.get("lastName") ?? ""),
        username: String(form.get("username") ?? ""),
        location: String(form.get("location") ?? ""),
        address: String(form.get("address") ?? ""),
        phone: String(form.get("phone") ?? ""),
        bio: String(form.get("bio") ?? ""),
        displayName: String(form.get("displayName") ?? ""),
        sharePhone: form.get("sharePhone") === "on",
      },
    }).then((result) => {
      setMessage(result.ok ? "Studio profile saved." : result.error);
      if (result.ok) studio.refresh();
    });
  }

  return (
    <div className="grid max-w-2xl gap-12">
      <form onSubmit={onProfile} className="grid gap-4">
        <h1 className="font-display text-5xl">Studio profile</h1>
        <Field label="Display name"><input className="field" name="displayName" defaultValue={profile.displayName} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name"><input className="field" name="firstName" defaultValue={profile.firstName} required /></Field>
          <Field label="Last name"><input className="field" name="lastName" defaultValue={profile.lastName} required /></Field>
        </div>
        <Field label="Username"><input className="field" name="username" defaultValue={profile.username} required /></Field>
        <Field label="City"><input className="field" name="location" defaultValue={profile.location} required /></Field>
        <Field label="Address"><textarea className="field" name="address" defaultValue={profile.address ?? ""} required /></Field>
        <Field label="Phone"><input className="field" name="phone" defaultValue={profile.phone ?? ""} required /></Field>
        <Field label="Public biography"><textarea className="field" name="bio" defaultValue={profile.bio ?? ""} /></Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="sharePhone" defaultChecked={profile.sharePhone} />
          Show my phone on public artwork pages
        </label>
        <button className="btn btn-clay" type="submit">Save profile</button>
        {message ? <p className="text-sm">{message}</p> : null}
      </form>

      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void updateBank({
            data: {
              bankName: String(form.get("bankName") ?? ""),
              bankAccountName: String(form.get("bankAccountName") ?? ""),
              bankAccountNumber: String(form.get("bankAccountNumber") ?? ""),
            },
          }).then((result) => setMessage(result.ok ? "Bank details replaced." : result.error));
        }}
      >
        <h2 className="font-display text-3xl">Bank account</h2>
        <p className="text-sm text-muted">Only you and a curator settling a payout can see the full number. It is never on the artwork page.</p>
        <Field label="Bank">
          <select className="field" name="bankName" defaultValue={bank.bankName}>
            {BANKS.map((name) => <option key={name}>{name}</option>)}
          </select>
        </Field>
        <Field label="Account name"><input className="field" name="bankAccountName" defaultValue={bank.bankAccountName} /></Field>
        <Field label="Account number"><input className="field" name="bankAccountNumber" defaultValue={bank.bankAccountNumber} /></Field>
        <button className="btn btn-ink" type="submit">Update bank</button>
      </form>

      <section id="agreement" className="grid gap-3">
        <h2 className="font-display text-3xl">Seller agreement</h2>
        <p className="text-sm text-ink-soft">{agreement?.text}</p>
        <p className="text-sm">Current fee {agreement ? formatNaira(agreement.currentFeeKobo) : ""}</p>
        {profile.needsAgreement ? (
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
            <span>I accept this fee. The box starts unchecked.</span>
          </label>
        ) : (
          <p className="text-sm text-moss">You have accepted the current fee.</p>
        )}
        {profile.needsAgreement ? (
          <button
            type="button"
            className="btn btn-clay"
            disabled={!accepted}
            onClick={() => void acceptCurrentFee({ data: { accepted: true } }).then(() => studio.refresh())}
          >
            Accept current fee
          </button>
        ) : null}
        <ul className="mt-4 grid gap-2 text-sm text-muted">
          {agreement?.history.map((row) => (
            <li key={row.acceptedAt}>{row.acceptedAt} · {formatNaira(row.feeKobo)} · {row.version}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
