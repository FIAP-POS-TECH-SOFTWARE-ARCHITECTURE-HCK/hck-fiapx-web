/** Cabeçalhos que valem para toda resposta da web (páginas, /bff e /health). */
export function cabecalhosSeguranca({ hsts }: { hsts: unknown }): Record<string, string> {
	const cabecalhos: Record<string, string> = {
		"x-content-type-options": "nosniff",
		"referrer-policy": "strict-origin-when-cross-origin",
		"x-frame-options": "DENY",
		// Respostas que não são página (JSON do /bff, /health) não carregam nada.
		"content-security-policy": "default-src 'none'; frame-ancestors 'none'",
	};
	// Só atrás de HTTPS (homolog e prod). Vem de NUXT_HSTS, que chega como texto.
	if (hsts === true || hsts === "true") cabecalhos["strict-transport-security"] = "max-age=31536000; includeSubDomains";
	return cabecalhos;
}

/**
 * CSP das páginas. Os scripts inline do Nuxt (importmap e configuração) recebem o nonce da resposta.
 * `conexoes` lista as origens para onde o navegador envia o vídeo (o bucket S3, ou o MiniStack no local).
 */
export function politicaDeConteudo({ nonce, conexoes }: { nonce: string; conexoes: string }): string {
	const origens = conexoes.split(/\s+/).filter(Boolean).join(" ");
	return [
		"default-src 'self'",
		`script-src 'self' 'nonce-${nonce}'`,
		// Vue aplica estilos dinâmicos (barra de progresso) pelo atributo style.
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data:",
		"font-src 'self'",
		`connect-src 'self' ${origens}`.trimEnd(),
		"object-src 'none'",
		"base-uri 'self'",
		"form-action 'self'",
		"frame-ancestors 'none'",
	].join("; ");
}

/** Coloca o nonce em cada <script> que ainda não tem um. */
export function aplicarNonce(trecho: string, nonce: string): string {
	return trecho.replace(/<script(?=[\s>])(?![^>]*\snonce=)/g, `<script nonce="${nonce}"`);
}
