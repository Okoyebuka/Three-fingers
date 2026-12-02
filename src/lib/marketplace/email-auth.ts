import { authClient } from "@/lib/auth/client";

const KEY = "grok-auth.bearer-token";

type SessionAtom = {
  get(): { data: { user?: { id: string } } | null };
  listen(listener: () => void): () => void;
};

type EmailClient = {
  signIn: {
    email: (input: Record<string, unknown>) => Promise<{ error: { message?: string } | null }>;
  };
  signUp: {
    email: (input: Record<string, unknown>) => Promise<{ error: { message?: string } | null }>;
  };
  $store: { atoms: { session: SessionAtom } };
};

const emailClient = authClient as unknown as EmailClient;

export function rememberSessionToken(token: string | null | undefined) {
  if (typeof window === "undefined" || !token) return;
  try {
    sessionStorage.setItem(KEY, token);
  } catch {
    /* ignore */
  }
}

export function clearSessionToken() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Use both letters and a number.";
  if (password !== confirm) return "Those passwords do not match.";
  return null;
}

function captureToken(ctx: { response: Response }) {
  rememberSessionToken(ctx.response.headers.get("set-auth-token"));
}

function sessionReady() {
  return Boolean(emailClient.$store.atoms.session.get().data?.user);
}

async function waitForSession() {
  if (sessionReady()) return;
  await new Promise<void>((resolve, reject) => {
    const unlisten = emailClient.$store.atoms.session.listen(() => {
      if (!sessionReady()) return;
      unlisten();
      resolve();
    });
    setTimeout(() => {
      unlisten();
      if (sessionReady()) resolve();
      else reject(new Error("Sign-in did not stick. Try again."));
    }, 4000);
  });
}

async function authEmail(
  kind: "signIn" | "signUp",
  body: Record<string, string>,
) {
  clearSessionToken();
  const run = kind === "signIn" ? emailClient.signIn.email : emailClient.signUp.email;
  const result = await run({
    ...body,
    fetchOptions: { onSuccess: captureToken },
  });
  if (result.error) {
    throw new Error(result.error.message || "That did not work. Check the details and try again.");
  }
  await waitForSession();
}

export function emailSignUp(input: { email: string; password: string; name: string }) {
  return authEmail("signUp", input);
}

export function emailSignIn(input: { email: string; password: string }) {
  return authEmail("signIn", input);
}

export async function changePassword(currentPassword: string, newPassword: string) {
  const token = typeof window === "undefined" ? null : sessionStorage.getItem(KEY);
  const response = await fetch("/api/auth/change-password", {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ currentPassword, newPassword, revokeOtherSessions: true }),
  });
  const payload = (await response.json().catch(() => ({}))) as { message?: string; token?: string };
  if (!response.ok) throw new Error(payload.message || "Could not change the password.");
  rememberSessionToken(response.headers.get("set-auth-token") || payload.token);
}
