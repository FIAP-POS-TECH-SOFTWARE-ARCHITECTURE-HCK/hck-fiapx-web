/** Formatos aceitos (os mesmos da API de vídeos). */
export const EXTENSOES_ACEITAS = ["mp4", "avi", "mov", "mkv", "wmv", "flv", "webm"] as const;

/** Valor do atributo `accept` do seletor de arquivos. */
export const ACCEPT_VIDEOS = EXTENSOES_ACEITAS.map((extensao) => `.${extensao}`).join(",");

/** Content-Type por extensão, para quando o navegador não informa (comum em .mkv e .flv). */
const CONTENT_TYPES: Record<string, string> = {
	mp4: "video/mp4",
	avi: "video/x-msvideo",
	mov: "video/quicktime",
	mkv: "video/x-matroska",
	wmv: "video/x-ms-wmv",
	flv: "video/x-flv",
	webm: "video/webm",
};

export function extensaoDe(nome: string): string {
	const ponto = nome.lastIndexOf(".");
	return ponto < 0 ? "" : nome.slice(ponto + 1).toLowerCase();
}

/** Content-Type de vídeo do arquivo (a API exige o prefixo `video/`). */
export function contentTypeDe(arquivo: File): string {
	return arquivo.type.startsWith("video/") ? arquivo.type : (CONTENT_TYPES[extensaoDe(arquivo.name)] ?? "video/mp4");
}

export function formatarTamanho(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	const unidades = ["KB", "MB", "GB"];
	let valor = bytes / 1024;
	let indice = 0;
	while (valor >= 1024 && indice < unidades.length - 1) {
		valor /= 1024;
		indice++;
	}
	return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unidades[indice]}`;
}

export type ResultadoValidacao = { ok: true } | { ok: false; motivo: string };

/** Conveniência no navegador; a validação que vale é a do servidor. */
export function validarArquivo(arquivo: File, limiteBytes: number): ResultadoValidacao {
	if (!(EXTENSOES_ACEITAS as readonly string[]).includes(extensaoDe(arquivo.name))) {
		return { ok: false, motivo: `Formato não suportado. Use: ${EXTENSOES_ACEITAS.join(", ")}.` };
	}
	if (arquivo.size === 0) return { ok: false, motivo: "O arquivo está vazio." };
	if (arquivo.size > limiteBytes) return { ok: false, motivo: `O arquivo passa do limite de ${formatarTamanho(limiteBytes)}.` };
	return { ok: true };
}
