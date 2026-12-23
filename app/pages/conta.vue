<script setup lang="ts">
import { ErroApi } from "~/utils/erros";

useHead({ title: "Minha conta · FIAP X" });

const CONFIRMACAO = "EXCLUIR";

const api = useApi();
const { usuario, sair } = useSessao();

const confirmacao = ref("");
const excluindo = ref(false);
const erro = ref("");
const podeExcluir = computed(() => confirmacao.value.trim() === CONFIRMACAO && !excluindo.value);

async function excluirConta() {
	if (!podeExcluir.value) return;
	erro.value = "";
	excluindo.value = true;
	try {
		await api.del("/bff/auth/me");
		usuario.value = null;
		await navigateTo("/entrar");
	} catch (e) {
		erro.value = e instanceof ErroApi ? e.message : "Não foi possível excluir a conta.";
	} finally {
		excluindo.value = false;
	}
}
</script>

<template>
	<section class="flex flex-col gap-6">
		<h1 class="text-2xl font-semibold">Minha conta</h1>
		<dl v-if="usuario" class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
			<dt class="font-medium">Nome</dt>
			<dd>{{ usuario.nome }}</dd>
			<dt class="font-medium">E-mail</dt>
			<dd>{{ usuario.email }}</dd>
		</dl>
		<div>
			<button type="button" class="rounded border border-slate-400 px-4 py-2" @click="sair">Sair</button>
		</div>
		<section class="rounded border border-red-300 p-4" aria-labelledby="titulo-excluir">
			<h2 id="titulo-excluir" class="text-lg font-semibold text-red-800">Excluir conta</h2>
			<p class="mt-1">Seus vídeos e arquivos .zip são apagados. Isso não pode ser desfeito.</p>
			<form class="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="excluirConta">
				<CampoTexto id="confirmacao" v-model="confirmacao" :rotulo="`Digite ${CONFIRMACAO} para confirmar`" preenchimento="off" />
				<button type="submit" class="rounded bg-red-700 px-4 py-2 font-medium text-white disabled:opacity-50" :disabled="!podeExcluir">
					{{ excluindo ? "Excluindo..." : "Excluir minha conta" }}
				</button>
			</form>
			<Aviso v-if="erro" tipo="erro" class="mt-3">{{ erro }}</Aviso>
		</section>
	</section>
</template>
