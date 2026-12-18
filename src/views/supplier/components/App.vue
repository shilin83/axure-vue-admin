<script setup lang="ts">
import List from "./List.vue";

const data = useObservable<Supplier[], []>(from(liveQuery(async () => await db.suppliers.toArray())), {
	initialValue: [],
});

const contacts = useObservable<Contact[], []>(from(liveQuery(async () => await db.contacts.toArray())), {
	initialValue: [],
});

const contracts = useObservable<Contract[], []>(from(liveQuery(async () => await db.contracts.toArray())), {
	initialValue: [],
});

const users = useObservable<SupplierUser[], []>(from(liveQuery(async () => await db.supplierUsers.toArray())), {
	initialValue: [],
});
</script>

<template>
	<Layout :active="MENU_KEY.SUPPLIER">
		<List :data="data" :contacts="contacts" :contracts="contracts" :users="users" />
	</Layout>
</template>
