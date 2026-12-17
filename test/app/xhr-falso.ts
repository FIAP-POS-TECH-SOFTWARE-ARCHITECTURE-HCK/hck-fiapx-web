import { vi } from "vitest";

/** XHR falso: cada instância fica em `instancias` para o teste controlar progresso e resposta. */
export class XhrFalso {
	static instancias: XhrFalso[] = [];
	metodo = "";
	url = "";
	corpo?: FormData;
	status = 0;
	upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
	onload?: () => void;
	onerror?: () => void;
	onabort?: () => void;

	constructor() {
		XhrFalso.instancias.push(this);
	}
	open(metodo: string, url: string) {
		this.metodo = metodo;
		this.url = url;
	}
	send(corpo: FormData) {
		this.corpo = corpo;
	}
	progresso(loaded: number, total: number, lengthComputable = true) {
		this.upload.onprogress?.({ lengthComputable, loaded, total });
	}
	responder(status: number) {
		this.status = status;
		this.onload?.();
	}
	falharRede() {
		this.onerror?.();
	}
	abortar() {
		this.onabort?.();
	}

	static instalar() {
		XhrFalso.instancias = [];
		vi.stubGlobal("XMLHttpRequest", XhrFalso);
	}
}
