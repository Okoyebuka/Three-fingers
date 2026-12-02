import { createFileRoute, Link } from "@tanstack/react-router";
import { Page, RequireAccount } from "@/components/market";
import { useStudio } from "@/components/shell";
import { listNotifications } from "@/lib/marketplace/api";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/dashboard")({ component: Dashboard });

function Dashboard() {
  return <RequireAccount><Dash /></RequireAccount>;
}

function Dash() {
  const { profile } = useStudio();
  const [notes, setNotes] = useState<Awaited<ReturnType<typeof listNotifications>>>([]);
  useEffect(() => {
    void listNotifications().then(setNotes);
  }, []);
  return (
    <Page>
      <p className="text-sm text-moss">Collector</p>
      <h1 className="font-display text-5xl">Hello, {profile?.firstName}</h1>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Link to="/explore" className="rounded-3xl border border-line bg-card p-5 font-display text-2xl">Browse artworks</Link>
        <Link to="/favorites" className="rounded-3xl border border-line bg-card p-5 font-display text-2xl">Saved works</Link>
        <Link to="/cart" className="rounded-3xl border border-line bg-card p-5 font-display text-2xl">Cart</Link>
        <Link to="/orders" className="rounded-3xl border border-line bg-card p-5 font-display text-2xl">Orders</Link>
        <Link to="/account" className="rounded-3xl border border-line bg-card p-5 font-display text-2xl">Edit profile</Link>
        <Link to="/sold" className="rounded-3xl border border-line bg-card p-5 font-display text-2xl">Sold collection</Link>
      </div>
      <h2 className="mt-12 font-display text-3xl">Notes</h2>
      <ul className="mt-4 grid gap-3">
        {notes.length === 0 ? <li className="text-muted">No notes yet.</li> : null}
        {notes.map((note) => (
          <li key={note.id} className="rounded-2xl border border-line px-4 py-3">
            <p className="font-medium">{note.title}</p>
            <p className="text-sm text-muted">{note.body}</p>
          </li>
        ))}
      </ul>
    </Page>
  );
}
