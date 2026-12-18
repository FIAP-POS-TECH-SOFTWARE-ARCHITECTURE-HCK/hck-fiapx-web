export type StatusVideo = "AGUARDANDO_UPLOAD" | "NA_FILA" | "PROCESSANDO" | "CONCLUIDO" | "FALHOU" | "EXPIRADO";

export type VideoResumo = {
	id: string;
	nomeArquivo: string;
	status: StatusVideo;
	tamanhoBytes: number;
	quantidadeFrames: number | null;
	criadoEm: string;
	atualizadoEm: string;
	erro: { codigo: string; motivo: string } | null;
};

/** Rótulos em português: mapa único usado em toda a interface. */
export const ROTULOS_STATUS: Record<StatusVideo, string> = {
	AGUARDANDO_UPLOAD: "Enviando",
	NA_FILA: "Na fila",
	PROCESSANDO: "Processando",
	CONCLUIDO: "Pronto",
	FALHOU: "Falhou",
	EXPIRADO: "Envio não concluído",
};

/** Estados que não mudam mais sozinhos: com todos os vídeos neles, a lista para de atualizar. */
export const ESTADOS_FINAIS: readonly StatusVideo[] = ["CONCLUIDO", "FALHOU", "EXPIRADO"];

export const estaFinalizado = (status: StatusVideo): boolean => ESTADOS_FINAIS.includes(status);

export const CORES_STATUS: Record<StatusVideo, string> = {
	AGUARDANDO_UPLOAD: "bg-slate-100 text-slate-800 border-slate-300",
	NA_FILA: "bg-slate-100 text-slate-800 border-slate-300",
	PROCESSANDO: "bg-blue-50 text-blue-900 border-blue-300",
	CONCLUIDO: "bg-green-50 text-green-900 border-green-300",
	FALHOU: "bg-red-50 text-red-900 border-red-300",
	EXPIRADO: "bg-amber-50 text-amber-900 border-amber-300",
};
