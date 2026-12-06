import { msg } from '#lib/i18n.ts';
import { TAGGER_URL } from '#lib/server/config.ts';
import { logLines } from './lines.ts';
import { taggerStatus, workerStatus } from '#lib/server/workerStatus.ts';

export const load = async ({ url }) => {
	const errors = url.searchParams.has('errors');
	const [worker, tagger] = await Promise.all([workerStatus(), taggerStatus()]);
	return { title: msg('Log'), errors, worker, tagger, hasTagger: !!TAGGER_URL, lines: logLines(errors, 0) };
};
