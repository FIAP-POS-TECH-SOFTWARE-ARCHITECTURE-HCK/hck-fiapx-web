import { defineEventHandler } from "h3";
import { chamarApi, lerCorpo, repassar } from "../../../utils/cliente-api";

/** Registra o vídeo e devolve o POST pré-assinado do S3 ({ url, campos }). */
export default defineEventHandler(async (event) => {
	const { nomeArquivo, tamanhoBytes, contentType } = await lerCorpo(event);
	return repassar(
		event,
		await chamarApi(event, "video", "/api/videos", { method: "POST", body: { nomeArquivo, tamanhoBytes, contentType } }),
	);
});
