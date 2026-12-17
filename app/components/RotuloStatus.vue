<script setup lang="ts">
import { CORES_STATUS, ROTULOS_STATUS, type StatusVideo } from "~/utils/status";

defineProps<{ status: StatusVideo }>();
</script>

<template>
	<span class="inline-block rounded-full border px-2 py-0.5 text-sm font-medium" :class="CORES_STATUS[status]" :data-status="status">
		{{ ROTULOS_STATUS[status] }}
	</span>
</template>
