/** Reads at build time (inlined by Next for client code): the public URL of the API that browsers call directly. */
export const PUBLIC_API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/+$/, "");
