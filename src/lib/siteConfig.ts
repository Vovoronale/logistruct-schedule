// Each deployed copy of the site shows its own object. The values are set at
// build time by scripts/site.mjs from sites/<name>/site.json, so separate
// sites never reference each other.
const env = import.meta.env as Record<string, string | undefined>;

export const OBJECT_NAME: string = env.VITE_OBJECT_NAME?.trim() || "Аквапарк «Став»";

// The company brand (LogiStruct logo and name) is shown unless a copy turns it off.
export const COMPANY_NAME: string | null = env.VITE_HIDE_COMPANY === "1" ? null : "LogiStruct";
