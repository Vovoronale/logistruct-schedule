import { createSessionCookie, passwordsMatch } from "../../lib/auth";
import { json, readJsonBody } from "../../lib/http";
import { verifyPassword } from "../../lib/passwords";

const ADMIN_LOGIN = "admin";

function textField(body: unknown, field: string): string | null {
  if (typeof body !== "object" || body === null || !(field in body)) return null;
  const value = (body as Record<string, unknown>)[field];
  return typeof value === "string" ? value : null;
}

// An empty login (or "admin") is the administrator, checked against
// ADMIN_PASSWORD as before; any other login is an editor from the editors table.
async function credentialsAreValid(env: Env, login: string, password: string): Promise<boolean> {
  if (!login || login.toLocaleLowerCase("uk-UA") === ADMIN_LOGIN) {
    // No administrator password configured means no administrator login.
    if (!env.ADMIN_PASSWORD) return false;
    return passwordsMatch(password, env.ADMIN_PASSWORD);
  }
  if (login.length > 40) return false;
  const editor = await env.DB
    .prepare("SELECT password_hash FROM editors WHERE login = ?")
    .bind(login)
    .first<{ password_hash: string }>();
  return editor ? verifyPassword(password, editor.password_hash) : false;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = await readJsonBody(request);
    const password = textField(body, "password");
    const login = (textField(body, "login") ?? "").trim();
    if (password === null || !(await credentialsAreValid(env, login, password))) {
      return json({ error: "Неправильний логін або пароль" }, 401);
    }

    return json(
      { authenticated: true },
      200,
      { "Set-Cookie": await createSessionCookie(env.SESSION_SECRET) },
    );
  } catch (error) {
    const status = error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400;
    return json({ error: "Не вдалося виконати вхід" }, status);
  }
};
