import { defineEventHandler } from "h3";
import { chamarApi, repassar } from "../../../utils/cliente-api";
import { limparSessao } from "../../../utils/sessao";

/** Exclui a conta e encerra a sessão. */
export default defineEventHandler(async (event) => {
	const resposta = await chamarApi(event, "auth", "/api/auth/me", { method: "DELETE" });
	if (resposta.status === 204) limparSessao(event);
	return repassar(event, resposta);
});
