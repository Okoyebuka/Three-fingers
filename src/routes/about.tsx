import { createFileRoute, Link } from "@tanstack/react-router";
import { Page } from "@/components/market";

export const Route = createFileRoute("/about")({ component: About });

function About() {
  return (
    <Page>
      <p className="text-sm text-moss">The studio</p>
      <h1 className="max-w-3xl font-display text-5xl sm:text-6xl">Three fingers on the edge of the sheet.</h1>
      <div className="mt-8 grid gap-8 text-lg text-ink-soft lg:grid-cols-2">
        <p>
          A printmaker steadies paper with three fingers. A potter does the same with a wall of clay. Three Fingers is a marketplace for that kind of work: digital files and handmade objects, each listed once.
        </p>
        <p>
          Buyers pay the price on the card. After the server verifies the payment, the artist is credited the price minus a flat studio fee. Bank numbers stay off the public page. Phone numbers appear only when the artist turns sharing on.
        </p>
      </div>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link to="/explore" className="btn btn-clay">Walk the wall</Link>
        <Link to="/sell" className="btn btn-ghost">Sell a work</Link>
      </div>
    </Page>
  );
}
