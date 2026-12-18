import { defineEventHandler } from "h3";
import { repassar } from "../../../utils/cliente-api";
import { limparSessao } from "../../../utils/sessao";

export default defineEventHandler((event) => {
	limparSessao(event);
	return repassar(event, { status: 204, corpo: null });
});
