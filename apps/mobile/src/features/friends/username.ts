export function cleanUsername(input: string) {
  const value = input.trim().toLowerCase().replace(/^@/, "");
  if (!/^[a-z][a-z0-9_]{2,23}$/.test(value)) {
    throw new Error(
      "Use 3–24 lowercase letters, numbers or underscores; start with a letter.",
    );
  }
  return value;
}
