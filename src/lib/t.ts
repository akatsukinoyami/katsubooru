// t() for components: the language comes with the page data (root layout).
import { page } from '$app/state';
import { translate, type Lang, type Vars } from './i18n';

export const t = (text: string, vars?: Vars) => translate((page.data.lang as Lang) ?? 'en', text, vars);
