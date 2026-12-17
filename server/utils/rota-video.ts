import { getRouterParam, type H3Event } from "h3";

/** Caminho do vídeo na API, com o id da rota escapado. */
export const caminhoVideo = (event: H3Event, sufixo = ""): string =>
	`/api/videos/${encodeURIComponent(getRouterParam(event, "id", { decode: true }) ?? "")}${sufixo}`;
