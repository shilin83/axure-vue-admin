<script setup lang="ts">
import type { ButtonEmits, ButtonProps } from "./types";

const { label } = defineProps<ButtonProps>();
const emit = defineEmits<ButtonEmits>();
</script>

<template>
	<ElButton
		:type="type"
		:size="size"
		:text="text"
		:color="color"
		:loading="loading"
		:disabled="disabled"
		@click="emit('click')"
	>
		<template v-if="icon !== undefined" #icon>
			<Icon :icon="icon" />
		</template>
		{{ label }}
	</ElButton>
</template>
