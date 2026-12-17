/** Falha no envio direto ao S3. `status` 0 = rede, CORS ou envio interrompido. */
export class ErroEnvio extends Error {
	constructor(readonly status: number) {
		super(status === 0 ? "Falha de rede no envio" : `O armazenamento recusou o envio (HTTP ${status})`);
		this.name = "ErroEnvio";
	}
}

/**
 * Envia o arquivo com o POST pré-assinado do S3. Usa XHR para ter o progresso do upload.
 * Os campos vão na ordem recebida e o arquivo por último, como o S3 exige.
 */
export function enviarParaS3(
	url: string,
	campos: Record<string, string>,
	arquivo: File,
	aoProgresso: (pct: number) => void,
): Promise<void> {
	const formulario = new FormData();
	for (const [nome, valor] of Object.entries(campos)) formulario.append(nome, valor);
	formulario.append("file", arquivo);

	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open("POST", url);
		xhr.upload.onprogress = (evento) => {
			if (evento.lengthComputable && evento.total > 0) aoProgresso(Math.round((evento.loaded / evento.total) * 100));
		};
		xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ErroEnvio(xhr.status)));
		xhr.onerror = () => reject(new ErroEnvio(0));
		xhr.onabort = () => reject(new ErroEnvio(0));
		xhr.send(formulario);
	});
}
