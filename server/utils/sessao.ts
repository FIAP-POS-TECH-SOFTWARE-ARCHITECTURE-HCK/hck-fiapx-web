import { deleteCookie, getCookie, setCookie, type H3Event } from "h3";

export const COOKIE_SESSAO = "fiapx_sessao";

/** O token fica só neste cookie httpOnly: o JavaScript do navegador nunca o enxerga. */
const opcoesCookie = () =>
	({
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax",
		path: "/",
	}) as const;

export function lerSessao(event: H3Event): string | null {
	return getCookie(event, COOKIE_SESSAO) || null;
}

export function gravarSessao(event: H3Event, token: string, expiresIn: number): void {
	setCookie(event, COOKIE_SESSAO, token, { ...opcoesCookie(), maxAge: expiresIn });
}

export function limparSessao(event: H3Event): void {
	deleteCookie(event, COOKIE_SESSAO, opcoesCookie());
}
