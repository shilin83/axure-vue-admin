import Input from "@/components/Input/Input.vue";
import Select from "@/components/Select/Select.vue";
import Switch from "@/components/Switch/Switch.vue";
import TreeSelect from "@/components/TreeSelect/TreeSelect.vue";
import Upload from "@/components/Upload/Upload.vue";

/** 表单 schema 可复用的组件映射 */
const COMPONENT_NAME = {
	INPUT: Input,
	UPLOAD: Upload,
	SWITCH: Switch,
	SELECT: Select,
	TREE_SELECT: TreeSelect,
} as const;

export { COMPONENT_NAME };
