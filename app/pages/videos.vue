<script setup lang="ts">
import type { VideoResumo } from "~/utils/status";

useHead({ title: "Meus vídeos · FIAP X" });

const lista = useListaVideos();
const mensagem = ref("");

onMounted(() => void lista.carregar());

async function excluir(video: VideoResumo) {
	if (!window.confirm(`Excluir "${video.nomeArquivo}"? O vídeo e o arquivo .zip serão apagados.`)) return;
	if (await lista.excluir(video.id)) mensagem.value = `"${video.nomeArquivo}" foi excluído.`;
}
</script>

<template>
	<div class="flex flex-col gap-8">
		<h1 class="text-2xl font-semibold">Meus vídeos</h1>
		<EnvioVideos @enviado="lista.carregar()" />
		<Aviso v-if="lista.erro.value" tipo="erro">{{ lista.erro.value }}</Aviso>
		<Aviso v-else-if="mensagem" tipo="sucesso">{{ mensagem }}</Aviso>
		<ListaVideos
			:itens="lista.itens.value"
			:pagina="lista.pagina.value"
			:total-paginas="lista.totalPaginas.value"
			:total="lista.total.value"
			@excluir="excluir"
			@baixar="(video) => lista.baixar(video.id)"
			@pagina="lista.irPara"
		/>
	</div>
</template>
