import { readFileSync } from "node:fs";

/** Quantidade de entradas de um .zip, lida do registro final do diretório central (EOCD). */
export function entradasDoZip(caminho: string): number {
	const dados = readFileSync(caminho);
	for (let i = dados.length - 22; i >= Math.max(0, dados.length - 65_557); i--) {
		if (dados.readUInt32LE(i) === 0x06054b50) return dados.readUInt16LE(i + 10);
	}
	throw new Error(`${caminho} não parece um .zip`);
}
