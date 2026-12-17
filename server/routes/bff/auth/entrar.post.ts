import { defineEventHandler } from "h3";
import { chamarApi, lerCorpo, repassar } from "../../../utils/cliente-api";
import { gravarSessao } from "../../../utils/sessao";

/** Login no auth: o token vai para o cookie httpOnly e não volta no corpo. */
export default defineEventHandler(async (event) => {
	const { email, senha } = await lerCorpo(event);
	const resposta = await chamarApi(event, "auth", "/api/auth/login", { method: "POST", body: { email, senha }, publica: true });
	if (resposta.status !== 200) return repassar(event, resposta);
	const { accessToken, expiresIn } = resposta.corpo as { accessToken: string; expiresIn: number };
	gravarSessao(event, accessToken, expiresIn);
	return repassar(event, { status: 204, corpo: null });
});
