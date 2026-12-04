// Icon dictionary (same idea as PerlicaGovernor): one MDI icon per concept.
// Use <Icon name="search" /> instead of importing from @mdi/js.
import {
	mdiMagnify, mdiCog, mdiApplicationCogOutline, mdiLogin, mdiLogout, mdiPlus, mdiTrashCanOutline, mdiReload,
	mdiPause, mdiPlay, mdiContentSave, mdiArrowLeft, mdiChevronLeft, mdiChevronRight,
	mdiDownload, mdiOpenInNew, mdiPostOutline, mdiBookOpenPageVariantOutline, mdiPencil, mdiDatabaseOutline, mdiWrenchOutline, mdiAlertCircle, mdiTagMultipleOutline, mdiCallMerge
} from '@mdi/js';

export const ICONS = {
	search: mdiMagnify,
	posts: mdiPostOutline,
	sets: mdiBookOpenPageVariantOutline,
	settings: mdiCog,
	admin: mdiApplicationCogOutline,
	login: mdiLogin,
	logout: mdiLogout,
	add: mdiPlus,
	delete: mdiTrashCanOutline,
	reload: mdiReload,
	pause: mdiPause,
	play: mdiPlay,
	save: mdiContentSave,
	back: mdiArrowLeft,
	prev: mdiChevronLeft,
	next: mdiChevronRight,
	edit: mdiPencil,
	download: mdiDownload,
	external: mdiOpenInNew,
	source: mdiDatabaseOutline,
	maintenance: mdiWrenchOutline,
	error: mdiAlertCircle,
	tags: mdiTagMultipleOutline,
	merge: mdiCallMerge
};
export type IconName = keyof typeof ICONS;
