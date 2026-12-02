import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Field, Page, RequireAccount } from "@/components/market";
import { useStudio } from "@/components/shell";
import { updateBuyer } from "@/lib/marketplace/api";
import { changePassword, passwordProblem } from "@/lib/marketplace/email-auth";

export const Route = createFileRoute("/account")({ component: AccountPage });

function AccountPage() {
  return <RequireAccount><Account /></RequireAccount>;
}

function Account() {
  const studio = useStudio();
  const profile = studio.profile;
  const [message, setMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  if (!profile) return null;

  function onProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void updateBuyer({
      data: {
        firstName: String(form.get("firstName") ?? ""),
        lastName: String(form.get("lastName") ?? ""),
        username: String(form.get("username") ?? ""),
        location: String(form.get("location") ?? ""),
      },
    }).then((result) => {
      setMessage(result.ok ? "Profile saved." : result.error);
      if (result.ok) studio.refresh();
    });
  }

  function onPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = String(form.get("next") ?? "");
    const problem = passwordProblem(next, String(form.get("confirm") ?? ""));
    if (problem) {
      setPasswordMessage(problem);
      return;
    }
    void changePassword(String(form.get("current") ?? ""), next)
      .then(() => setPasswordMessage("Password updated."))
      .catch((error: unknown) => setPasswordMessage(error instanceof Error ? error.message : "Could not update the password."));
  }

  return (
    <Page>
      <h1 className="font-display text-5xl">Account</h1>
      <form onSubmit={onProfile} className="mt-8 grid max-w-xl gap-4">
        <Field label="First name"><input className="field" name="firstName" defaultValue={profile.firstName} required /></Field>
        <Field label="Last name"><input className="field" name="lastName" defaultValue={profile.lastName} required /></Field>
        <Field label="Username"><input className="field" name="username" defaultValue={profile.username} required /></Field>
        <Field label="Location"><input className="field" name="location" defaultValue={profile.location} required /></Field>
        <button className="btn btn-clay" type="submit">Save profile</button>
        {message ? <p className="text-sm">{message}</p> : null}
      </form>
      <form onSubmit={onPassword} className="mt-12 grid max-w-xl gap-4">
        <h2 className="font-display text-3xl">Password</h2>
        <p className="text-sm text-muted">Email delivery is not connected, so password changes happen here while you are signed in.</p>
        <Field label="Current password"><input className="field" name="current" type="password" required /></Field>
        <Field label="New password"><input className="field" name="next" type="password" required /></Field>
        <Field label="Confirm new password"><input className="field" name="confirm" type="password" required /></Field>
        <button className="btn btn-ink" type="submit">Change password</button>
        {passwordMessage ? <p className="text-sm">{passwordMessage}</p> : null}
      </form>
    </Page>
  );
}
