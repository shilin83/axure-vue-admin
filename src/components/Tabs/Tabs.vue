<script setup lang="ts">
import type { TabsProps } from "./types";

const { schema } = defineProps<TabsProps>();
const model = defineModel<string>();
</script>

<template>
	<ElTabs v-model="model" type="border-card">
		<ElTabPane v-for="item in schema" :key="item.name" :name="item.name">
			<template v-if="item.label !== undefined" #label>
				<component :is="item.label()" />
			</template>

			<component v-if="item.render !== undefined" :is="item.render()" />
		</ElTabPane>
	</ElTabs>
</template>
