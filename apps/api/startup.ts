import { randomBytes } from "node:crypto";

export function config(env: NodeJS.ProcessEnv, local: boolean) {
  const secret = local
    ? randomBytes(32).toString("hex")
    : env.JWT_SECRET?.trim();
  const setup = local ? "local-development" : env.SETUP_CODE?.trim();
  const uri = local ? undefined : env.MONGODB_URI?.trim();
  const errors: string[] = [];
  if (!local && !uri)
    errors.push(
      "MONGODB_URI is missing. Add the Atlas connection string in Render Environment.",
    );
  else if (uri && !/^mongodb(\+srv)?:\/\//.test(uri))
    errors.push(
      "MONGODB_URI must start with mongodb:// or mongodb+srv:// without surrounding quotes.",
    );
  if (secret && secret.length < 32)
    errors.push("JWT_SECRET must contain at least 32 characters.");
  if (setup && setup.length < 16)
    errors.push("SETUP_CODE must contain at least 16 characters.");
  if (secret && secret === setup)
    errors.push("JWT_SECRET and SETUP_CODE must be different.");
  if (errors.length) throw new ConfigurationError(errors.join(" "));
  if (!secret)
    console.warn(
      "JWT_SECRET missing. Using a random instance key. Sessions expire on restart. Set a shared random JWT_SECRET before scaling.",
    );
  if (!setup)
    console.warn(
      "SETUP_CODE missing. Society registration disabled. Set a random SETUP_CODE to enable registration.",
    );
  return {
    uri,
    secret: secret || randomBytes(48).toString("hex"),
    setup: setup || "",
  };
}
class ConfigurationError extends Error {}
export function diagnose(error: unknown) {
  if (error instanceof ConfigurationError) return error.message;
  const e = error as {
    code?: string | number;
    name?: string;
    message?: string;
  };
  if (e.code === 18 || /auth.*fail/i.test(e.message || ""))
    return "Atlas authentication failed. Check database user, password encoding and authSource.";
  if (e.code === 13)
    return "Atlas denied database or index access. Grant readWrite on trishank_smart_living_360.";
  if (
    ["ENOTFOUND", "EAI_AGAIN", "ENODATA", "ESERVFAIL"].includes(
      String(e.code),
    ) ||
    /querySrv|queryTxt/i.test(e.message || "")
  )
    return "MongoDB DNS lookup failed. Check Atlas cluster hostname and DNS availability.";
  if (e.name === "MongoParseError")
    return "Invalid MongoDB URI. Check special character encoding and URI options.";
  if (e.name === "MongooseServerSelectionError")
    return "Cannot reach MongoDB. Check cluster status, TLS and Atlas Network Access for Render outbound IP ranges.";
  return "Database initialization failed. Check MongoDB connectivity and index compatibility.";
}
