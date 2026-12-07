// Icon dictionary (same idea as PerlicaGovernor): one MDI icon per concept.
// Use <Icon name="search" /> instead of importing from @mdi/js.
import {
	mdiMagnify, mdiCog, mdiApplicationCogOutline, mdiLogin, mdiLogout, mdiPlus, mdiTrashCanOutline, mdiReload,
	mdiPause, mdiPlay, mdiContentSave, mdiArrowLeft, mdiChevronLeft, mdiChevronRight, mdiChevronDoubleLeft, mdiChevronDoubleRight,
	mdiDownload, mdiOpenInNew, mdiPostOutline, mdiBookOpenPageVariantOutline, mdiPencil, mdiDatabaseOutline, mdiWrenchOutline, mdiAlertCircle, mdiTagMultipleOutline, mdiClose, mdiStar, mdiStarOutline, mdiInformationOutline, mdiAutoFix, mdiTextBoxOutline, mdiAccountMultipleOutline, mdiKeyVariant, mdiBellOutline,
	mdiTranslate, mdiTranslateOff, mdiShareVariant, mdiMessageTextOutline, mdiMessageImageOutline, mdiFormatText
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
	first: mdiChevronDoubleLeft,
	last: mdiChevronDoubleRight,
	edit: mdiPencil,
	download: mdiDownload,
	external: mdiOpenInNew,
	source: mdiDatabaseOutline,
	maintenance: mdiWrenchOutline,
	log: mdiTextBoxOutline,
	users: mdiAccountMultipleOutline,
	key: mdiKeyVariant,
	error: mdiAlertCircle,
	tags: mdiTagMultipleOutline,
	close: mdiClose,
	star: mdiStar,
	starOff: mdiStarOutline,
	info: mdiInformationOutline,
	autoTag: mdiAutoFix,
	subs: mdiBellOutline,
	translate: mdiTranslate,
	translateOff: mdiTranslateOff,
	share: mdiShareVariant,
	shareNotes: mdiMessageImageOutline,
	notes: mdiMessageTextOutline,
	original: mdiFormatText
};
export type IconName = keyof typeof ICONS;
