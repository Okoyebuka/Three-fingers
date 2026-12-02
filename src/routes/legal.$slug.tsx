import { createFileRoute, notFound } from "@tanstack/react-router";
import { Page } from "@/components/market";
import { getPublicConfig } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";

const SLUGS = ["terms", "privacy", "fees", "contact", "seller-terms"] as const;
type Slug = (typeof SLUGS)[number];

export const Route = createFileRoute("/legal/$slug")({
  loader: () => getPublicConfig(),
  component: Legal,
});

function Legal() {
  const { slug } = Route.useParams();
  const config = Route.useLoaderData();
  if (!SLUGS.includes(slug as Slug)) throw notFound();
  const fee = formatNaira(config.feeKobo);
  const pages: Record<Slug, { title: string; body: string[] }> = {
    terms: {
      title: "Terms of use",
      body: [
        "Three Fingers lists unique digital and handmade works. A listing can be bought once.",
        "You must be at least the stated minimum age. Buyers give a name, username, age, and location. Sellers also give an address, phone, and bank details for payouts.",
        "Payment is recorded only after the server verifies it. Refreshing a page is not proof of payment.",
        "Sample studios on the wall are marked. Their works can be purchased, and those sales count.",
      ],
    },
    privacy: {
      title: "Privacy",
      body: [
        "We collect only what a marketplace needs: account details, artwork, orders, and the bank information a seller provides for payouts.",
        "Bank account numbers are not shown on artwork pages. A curator can see them when settling a payout. Phone numbers are public only if the seller turns sharing on.",
        "This notice is written with the Nigeria Data Protection Act 2023 in mind: a stated purpose for each field, limited access, and a way to ask for correction via the contact address.",
        "Passwords are stored as hashes by the account system. We do not send a verification email until mail delivery is connected.",
      ],
    },
    fees: {
      title: "Seller fee",
      body: [
        `The studio fee is ${fee} on every successfully completed sale. It is deducted from the artist, not added to the buyer’s price.`,
        config.lowValuePolicy,
        "Each order stores the fee that applied that day. Later changes do not rewrite old sales. If the fee changes, a seller accepts the new amount before new work can sell.",
        "A full refund reverses the fee and the artist’s earnings entry. If a payout was already sent, the balance can go negative until a later sale covers it.",
      ],
    },
    "seller-terms": {
      title: "Seller agreement",
      body: [
        `By opening a studio you authorize a fee of ${fee} on each verified sale.`,
        "The acceptance is stored with your account, the fee amount, the wording, and the time. A pre-ticked box is not used.",
      ],
    },
    contact: {
      title: "Contact",
      body: [config.contactAddress, config.contactPhone, config.contactEmail, "For an order problem, write from the artwork page or from your orders."],
    },
  };
  const page = pages[slug as Slug];
  return (
    <Page>
      <h1 className="font-display text-5xl">{page.title}</h1>
      <div className="mt-6 grid max-w-2xl gap-4 text-ink-soft">
        {page.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
    </Page>
  );
}
