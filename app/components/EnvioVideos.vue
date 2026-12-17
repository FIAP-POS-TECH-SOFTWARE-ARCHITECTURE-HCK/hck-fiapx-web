<script setup lang="ts">
import { ACCEPT_VIDEOS, EXTENSOES_ACEITAS, formatarTamanho } from "~/utils/arquivos";
import { useEnvioVideos, type EstadoEnvio, type ItemEnvio } from "~/composables/useEnvioVideos";

const emit = defineEmits<{ enviado: [item: ItemEnvio] }>();

const { itens, emAndamento, adicionar, tentarDeNovo, remover } = useEnvioVideos({ aoEnviar: (item) => emit("enviado", item) });
const limite = formatarTamanho(Number(useRuntimeConfig().public.tamanhoMaximoBytes));
const arrastando = ref(false);
const seletor = ref<HTMLInputElement>();

const ROTULOS: Record<EstadoEnvio, string> = {
	aguardando: "Aguardando",
	enviando: "Enviando",
	enviado: "Enviado",
	falhou: "Falha no envio",
	invalido: "Não enviado",
};

function escolher(evento: Event) {
	const entrada = evento.target as HTMLInputElement;
	if (entrada.files?.length) adicionar(Array.from(entrada.files));
	entrada.value = "";
}

function soltar(evento: DragEvent) {
	arrastando.value = false;
	const arquivos = evento.dataTransfer?.files;
	if (arquivos?.length) adicionar(Array.from(arquivos));
}

defineExpose({ emAndamento });
</script>

<template>
	<section aria-labelledby="titulo-envio" class="flex flex-col gap-3">
		<h2 id="titulo-envio" class="text-lg font-semibold">Enviar vídeos</h2>
		<div
			data-teste="area-envio"
			class="flex flex-col items-center gap-2 rounded border-2 border-dashed px-4 py-6 text-center"
			:class="arrastando ? 'border-blue-600 bg-blue-50' : 'border-slate-300 bg-white'"
			@dragover.prevent="arrastando = true"
			@dragleave.prevent="arrastando = false"
			@drop.prevent="soltar"
		>
			<p>Arraste os vídeos para cá ou</p>
			<input
				id="seletor-videos"
				ref="seletor"
				type="file"
				multiple
				:accept="ACCEPT_VIDEOS"
				class="peer sr-only"
				aria-describedby="regras-envio"
				@change="escolher"
			/>
			<label
				for="seletor-videos"
				class="cursor-pointer rounded bg-blue-700 px-4 py-2 font-medium text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600"
			>
				Escolher vídeos
			</label>
			<p id="regras-envio" class="text-sm text-slate-600">Formatos: {{ EXTENSOES_ACEITAS.join(", ") }}. Até {{ limite }} por vídeo.</p>
		</div>

		<p v-if="emAndamento > 0" role="status" class="text-sm">Não feche esta página até os envios terminarem.</p>

		<ul v-if="itens.length" class="flex flex-col gap-2" aria-label="Envios">
			<li v-for="item in itens" :key="item.id" class="rounded border border-slate-200 bg-white p-3" :data-estado="item.estado">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span class="max-w-full truncate font-medium sm:max-w-md" :title="item.nome">{{ item.nome }}</span>
					<span class="text-sm text-slate-600">{{ formatarTamanho(item.tamanho) }} · {{ ROTULOS[item.estado] }}</span>
				</div>
				<progress
					v-if="item.estado === 'enviando' || item.estado === 'enviado'"
					class="mt-2 w-full"
					max="100"
					:value="item.progresso"
					:aria-label="`Progresso do envio de ${item.nome}`"
				>
					{{ item.progresso }}%
				</progress>
				<p v-if="item.motivo" class="mt-1 text-sm text-red-700">{{ item.motivo }}</p>
				<div v-if="item.estado === 'falhou' || item.estado === 'invalido'" class="mt-2 flex gap-2">
					<button
						v-if="item.estado === 'falhou'"
						type="button"
						class="rounded border border-slate-400 px-3 py-1 text-sm"
						@click="tentarDeNovo(item)"
					>
						Tentar de novo
					</button>
					<button type="button" class="rounded px-3 py-1 text-sm underline" @click="remover(item)">Remover da lista</button>
				</div>
			</li>
		</ul>
	</section>
</template>
