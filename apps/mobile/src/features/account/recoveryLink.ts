export function recoveryTokenFromLink(link: string, projectUrl: string) {
  let address: URL;
  try {
    address = new URL(link.trim());
  } catch {
    throw new Error("Paste the full reset link from the Supabase email.");
  }
  if (
    address.protocol !== "https:" ||
    address.hostname !== new URL(projectUrl).hostname ||
    address.pathname !== "/auth/v1/verify" ||
    address.searchParams.get("type") !== "recovery"
  ) {
    throw new Error("This is not a Binju password reset link.");
  }
  const tokenHash = address.searchParams.get("token");
  if (!tokenHash)
    throw new Error("The reset link is missing its one-time token.");
  return tokenHash;
}
