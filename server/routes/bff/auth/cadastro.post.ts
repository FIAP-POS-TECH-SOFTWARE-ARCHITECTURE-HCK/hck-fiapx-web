import { defineEventHandler } from "h3";
import { chamarApi, lerCorpo, repassar } from "../../../utils/cliente-api";

export default defineEventHandler(async (event) => {
	const { nome, email, senha } = await lerCorpo(event);
	return repassar(
		event,
		await chamarApi(event, "auth", "/api/auth/cadastro", { method: "POST", body: { nome, email, senha }, publica: true }),
	);
});
