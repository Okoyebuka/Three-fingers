export type ArtCard = {
  id: string;
  title: string;
  priceKobo: number;
  category: string;
  location: string;
  sellerName: string;
  sellerId: string;
  isSample: boolean;
  status: string;
  imageUrl: string;
  createdAt: string;
};

export type Profile = {
  userId: string;
  role: "buyer" | "seller";
  isAdmin: boolean;
  username: string;
  firstName: string;
  lastName: string;
  displayName: string;
  age: number | null;
  sex: string | null;
  location: string;
  address: string | null;
  phone: string | null;
  bio: string | null;
  sharePhone: boolean;
  sellerStatus: string;
  bankName: string | null;
  bankAccountName: string | null;
  bankLast4: string | null;
  isSample: boolean;
  needsAgreement: boolean;
};

export type PublicConfig = {
  feeKobo: number;
  feeVersion: string;
  minAge: number;
  reviewRequired: boolean;
  approvalRequired: boolean;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  lowValuePolicy: string;
};

export type HomeData = {
  config: PublicConfig;
  featured: ArtCard[];
  digital: ArtCard[];
  handmade: ArtCard[];
  recent: ArtCard[];
  artists: ArtistCard[];
  stats: {
    sales: number;
    published: number;
    sold: number;
    sellers: number;
    categories: number;
    volumeKobo: number;
  };
};

export type ArtistCard = {
  userId: string;
  displayName: string;
  location: string;
  bio: string;
  isSample: boolean;
  username: string;
  imageUrl: string | null;
  works: number;
};

export type ArtworkDetail = ArtCard & {
  description: string;
  dimensions: string | null;
  medium: string | null;
  year: number | null;
  availability: string | null;
  images: string[];
  phone: string | null;
  bio: string | null;
  username: string;
  sellerStatus: string;
  featured: boolean;
  rating: number | null;
  ratingCount: number;
  reviews: { id: string; author: string; rating: number; body: string; createdAt: string }[];
  related: ArtCard[];
};

export type OrderReceipt = {
  id: string;
  status: string;
  grossKobo: number;
  feeKobo: number;
  processingKobo: number;
  netKobo: number;
  title: string;
  artworkId: string;
  imageUrl: string | null;
  sellerName: string;
  buyerName: string;
  createdAt: string;
  paidAt: string | null;
  category: "digital" | "handmade" | "";
  fileUrl: string | null;
};

export const SEX_OPTIONS = ["Female", "Male", "Non-binary", "Prefer not to say"] as const;

export const BANKS = [
  "Access Bank",
  "Fidelity Bank",
  "First Bank",
  "GTBank",
  "Kuda",
  "Moniepoint",
  "Opay",
  "Palmpay",
  "Polaris Bank",
  "Stanbic IBTC",
  "Sterling Bank",
  "UBA",
  "Union Bank",
  "Wema Bank",
  "Zenith Bank",
  "Other",
] as const;
